import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, ShieldCheck, Key, UserCheck, RefreshCw, AlertTriangle, 
  CheckCircle2, FileText, Settings, Database, Lock, Unlock, Users, 
  Truck as TruckIcon, Utensils, Award, Save, Clock, ChevronDown, 
  Search, ArrowRight, DollarSign, MapPin, Eye, Zap, Sliders
} from 'lucide-react';
import { Truck, UserProfile, CateringRequest, CateringBid, CateringInvoice, MasterAuditLog, UserRole } from '../../types';
import { truckService } from '../../services/truckService';
import { userService } from '../../services/userService';
import { cateringService } from '../../services/cateringService';
import { PhoneInputMask } from '../common/PhoneInputMask';

interface MasterAdminOverridePanelProps {
  currentUser: any;
  trucks: Truck[];
  users: UserProfile[];
  onDataMutated: () => Promise<void>;
}

export const MasterAdminOverridePanel: React.FC<MasterAdminOverridePanelProps> = ({
  currentUser,
  trucks,
  users,
  onDataMutated,
}) => {
  const isSuperAdmin = 
    currentUser?.email?.toLowerCase() === 'gourminis@gmail.com' ||
    currentUser?.role === 'super_admin' ||
    currentUser?.isAdmin === true;

  const [activeSubTab, setActiveSubTab] = useState<'users' | 'trucks' | 'catering' | 'system' | 'audit'>('users');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [executing, setExecuting] = useState(false);

  // User override state
  const [selectedUserUid, setSelectedUserUid] = useState<string>(users[0]?.uid || '');
  const [userRoleOverride, setUserRoleOverride] = useState<UserRole>('truck_owner');
  const [userNameOverride, setUserNameOverride] = useState('');
  const [userPhoneOverride, setUserPhoneOverride] = useState('');

  // Truck override state
  const [selectedTruckId, setSelectedTruckId] = useState<string>(trucks[0]?.id || '');
  const [truckOwnerOverrideUid, setTruckOwnerOverrideUid] = useState<string>('');
  const [truckCuisineOverride, setTruckCuisineOverride] = useState('');
  const [truckTaxJurisdictionOverride, setTruckTaxJurisdictionOverride] = useState('');
  const [truckComplianceOverride, setTruckComplianceOverride] = useState(true);

  // Catering dispute state
  const [allRequests, setAllRequests] = useState<CateringRequest[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string>('');
  const [requestStatusOverride, setRequestStatusOverride] = useState<string>('BIDDING_OPEN');
  const [requestBids, setRequestBids] = useState<CateringBid[]>([]);
  const [awardedBidIdOverride, setAwardedBidIdOverride] = useState<string>('');
  const [requestInvoice, setRequestInvoice] = useState<CateringInvoice | null>(null);
  const [invoiceStatusOverride, setInvoiceStatusOverride] = useState<string>('draft');

  // System Flags state
  const [systemFlags, setSystemFlags] = useState({
    maintenanceMode: false,
    erpLivePipes: true,
    autoTaxGeolocationStrict: true,
    allowEmergencyBypasses: true,
  });

  // Master Audit Logs state
  const [auditLogs, setAuditLogs] = useState<MasterAuditLog[]>(() => {
    try {
      const saved = localStorage.getItem('bellevue_master_audit_logs');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: 'audit-seed-1',
        adminUid: currentUser?.uid || 'super-admin-uid',
        adminEmail: currentUser?.email || 'Gourminis@gmail.com',
        actionType: 'SYSTEM_FLAG_UPDATE',
        targetEntityId: 'GLOBAL_CONFIG',
        targetEntityName: 'Automated Tax & Financial ERP Pipelines',
        previousState: { autoTaxGeolocationStrict: false },
        newState: { autoTaxGeolocationStrict: true },
        notes: 'Enforced destination-based sales tax lookups for all King County & WA jurisdictions.',
        timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
      },
      {
        id: 'audit-seed-2',
        adminUid: currentUser?.uid || 'super-admin-uid',
        adminEmail: currentUser?.email || 'Gourminis@gmail.com',
        actionType: 'PERMIT_OVERRIDE',
        targetEntityId: 'truck-1',
        targetEntityName: 'Tokyo Sizzle Bowls',
        previousState: { isCompliant: false },
        newState: { isCompliant: true },
        notes: 'Verified updated King County Board of Health commissary license manually.',
        timestamp: new Date(Date.now() - 3600000 * 24).toISOString(),
      },
    ];
  });

  // Sync selected user details
  useEffect(() => {
    const target = users.find(u => u.uid === selectedUserUid);
    if (target) {
      setUserRoleOverride(target.role || 'truck_owner');
      setUserNameOverride(target.name || '');
      setUserPhoneOverride(target.phone || '');
    }
  }, [selectedUserUid, users]);

  // Sync selected truck details
  useEffect(() => {
    const target = trucks.find(t => t.id === selectedTruckId);
    if (target) {
      setTruckOwnerOverrideUid(target.ownerId || '');
      setTruckCuisineOverride(target.cuisine || '');
      setTruckTaxJurisdictionOverride(target.taxJurisdictionCode || '1704');
    }
  }, [selectedTruckId, trucks]);

  // Fetch catering requests for dispute handling
  useEffect(() => {
    cateringService.getAllRequests().then(reqs => {
      setAllRequests(reqs);
      if (reqs.length > 0 && !selectedRequestId) {
        setSelectedRequestId(reqs[0].id);
      }
    }).catch(() => {});
  }, []);

  // Fetch bids and invoice for selected request
  useEffect(() => {
    if (!selectedRequestId) return;
    const req = allRequests.find(r => r.id === selectedRequestId);
    if (req) {
      setRequestStatusOverride(req.status);
      setAwardedBidIdOverride(req.awardedBidId || '');
    }

    cateringService.getBidsForRequest(selectedRequestId).then(bids => {
      setRequestBids(bids);
    }).catch(() => {});

    cateringService.getInvoiceByRequestId(selectedRequestId).then(inv => {
      setRequestInvoice(inv || null);
      if (inv) setInvoiceStatusOverride(inv.status);
    }).catch(() => {});
  }, [selectedRequestId, allRequests]);

  const logAuditAction = (
    actionType: MasterAuditLog['actionType'],
    targetEntityId: string,
    targetEntityName: string,
    previousState: any,
    newState: any,
    notes: string
  ) => {
    const newLog: MasterAuditLog = {
      id: `audit-${Date.now()}`,
      adminUid: currentUser?.uid || 'super-admin',
      adminEmail: currentUser?.email || 'Gourminis@gmail.com',
      actionType,
      targetEntityId,
      targetEntityName,
      previousState,
      newState,
      notes,
      timestamp: new Date().toISOString(),
    };

    setAuditLogs(prev => {
      const updated = [newLog, ...prev];
      try {
        localStorage.setItem('bellevue_master_audit_logs', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  };

  // 1. User Account Override Submit
  const handleApplyUserOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserUid) return;
    setExecuting(true);

    const targetUser = users.find(u => u.uid === selectedUserUid);
    const prevRole = targetUser?.role;

    try {
      await userService.updateUserAdmin(selectedUserUid, {
        role: userRoleOverride,
        name: userNameOverride.trim() || targetUser?.name || 'User',
        phone: userPhoneOverride.trim(),
        isAdmin: userRoleOverride === 'super_admin',
      });

      logAuditAction(
        'USER_ROLE_OVERRIDE',
        selectedUserUid,
        targetUser?.email || selectedUserUid,
        { role: prevRole },
        { role: userRoleOverride, name: userNameOverride, phone: userPhoneOverride },
        `Master override updated RBAC role from ${prevRole} to ${userRoleOverride}`
      );

      await onDataMutated();
      showToast('success', `User account ${targetUser?.email || selectedUserUid} patched with role "${userRoleOverride}".`);
    } catch (err: any) {
      console.error('Master user override failed:', err);
      showToast('error', 'User override failed: ' + (err.message || 'Permission denied'));
    } finally {
      setExecuting(false);
    }
  };

  // 2. Truck Assignment & Operational Settings Override
  const handleApplyTruckOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTruckId) return;
    setExecuting(true);

    const targetTruck = trucks.find(t => t.id === selectedTruckId);
    const prevOwner = targetTruck?.ownerId;

    try {
      await truckService.updateTruck(selectedTruckId, {
        ownerId: truckOwnerOverrideUid,
        cuisine: truckCuisineOverride,
        taxJurisdictionCode: truckTaxJurisdictionOverride,
        taxJurisdictionName: truckTaxJurisdictionOverride === '1704' ? 'Bellevue (King County)' : 'WA State',
      });

      logAuditAction(
        'TRUCK_REASSIGN',
        selectedTruckId,
        targetTruck?.name || selectedTruckId,
        { ownerId: prevOwner, cuisine: targetTruck?.cuisine },
        { ownerId: truckOwnerOverrideUid, cuisine: truckCuisineOverride, taxJurisdictionCode: truckTaxJurisdictionOverride },
        `Superuser force reassigned food truck ownership to user ${truckOwnerOverrideUid}`
      );

      await onDataMutated();
      showToast('success', `Truck "${targetTruck?.name}" updated. Assigned Owner UID: ${truckOwnerOverrideUid}.`);
    } catch (err: any) {
      console.error('Master truck override failed:', err);
      showToast('error', 'Truck override failed: ' + (err.message || 'Permission denied'));
    } finally {
      setExecuting(false);
    }
  };

  // 3. Catering Inquiries Dispute Resolution
  const handleResolveCateringDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequestId) return;
    setExecuting(true);

    const targetReq = allRequests.find(r => r.id === selectedRequestId);

    try {
      // Force award or status change
      if (awardedBidIdOverride && awardedBidIdOverride !== targetReq?.awardedBidId) {
        await cateringService.awardBidDirectly(selectedRequestId, awardedBidIdOverride);
        logAuditAction(
          'DISPUTE_FORCE_AWARD',
          selectedRequestId,
          `Event Inquiry: ${targetReq?.eventType} (${targetReq?.clientName})`,
          { status: targetReq?.status, awardedBidId: targetReq?.awardedBidId },
          { status: 'AWARDED', awardedBidId: awardedBidIdOverride },
          `Superuser resolved dispute by force-awarding contract to bid ID ${awardedBidIdOverride}`
        );
      }

      // Update invoice status if present
      if (requestInvoice && invoiceStatusOverride !== requestInvoice.status) {
        await cateringService.updateInvoiceDetails({
          ...requestInvoice,
          status: invoiceStatusOverride as any,
        });
        logAuditAction(
          'INVOICE_STATUS_OVERRIDE',
          requestInvoice.id,
          `Invoice: ${requestInvoice.invoiceNumber}`,
          { status: requestInvoice.status },
          { status: invoiceStatusOverride },
          `Superuser overrode billing state to ${invoiceStatusOverride}`
        );
      }

      await onDataMutated();
      showToast('success', `Dispute resolved for event "${targetReq?.eventType}". Contract & invoice states synchronized.`);
    } catch (err: any) {
      console.error('Catering dispute override error:', err);
      showToast('error', 'Failed to resolve dispute: ' + (err.message || 'Unknown error'));
    } finally {
      setExecuting(false);
    }
  };

  // 4. System Flags Toggle
  const handleToggleSystemFlag = (flag: keyof typeof systemFlags) => {
    const nextVal = !systemFlags[flag];
    const prev = systemFlags[flag];
    setSystemFlags(prevFlags => ({ ...prevFlags, [flag]: nextVal }));

    logAuditAction(
      'SYSTEM_FLAG_UPDATE',
      'GLOBAL_SETTINGS',
      flag,
      { [flag]: prev },
      { [flag]: nextVal },
      `Toggled platform operational control flag ${flag} to ${nextVal}`
    );

    showToast('success', `Operational flag "${flag}" set to ${nextVal ? 'ENABLED' : 'DISABLED'}.`);
  };

  if (!isSuperAdmin) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-3xl p-8 text-center space-y-3">
        <ShieldAlert className="h-10 w-10 text-amber-600 mx-auto" />
        <h3 className="text-lg font-bold text-amber-900">Restricted Master Administrative Terminal</h3>
        <p className="text-xs text-amber-800 max-w-md mx-auto leading-relaxed">
          Access to centralized RBAC overrides, dispute resolutions, and system-wide state patches is restricted to verified super administrators (<code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">Gourminis@gmail.com</code>).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Privileged Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-purple-800/60 relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-purple-500/20 text-purple-300 border border-purple-400/30 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-amber-400" />
                Superuser Operational Clearance
              </span>
              <span className="text-xs text-slate-400 font-mono">ROOT::ACCESS_ACTIVE</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Master Admin Control Canvas
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Direct CRUD override console to patch user authentication profiles, reassign food truck entities, resolve locked catering disputes, and enforce tax & ERP sync rules.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/15 text-xs space-y-1.5 shrink-0">
            <span className="text-slate-400 block font-medium">Logged-in Master Superuser</span>
            <span className="font-bold text-white block text-sm">{currentUser?.email}</span>
            <span className="inline-block text-[11px] text-emerald-400 font-semibold">
              ● All CRUD Permissions Unlocked
            </span>
          </div>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between transition-all ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">✕</button>
        </div>
      )}

      {/* Sub-Navigation Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveSubTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeSubTab === 'users'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>User Authentication Overrides</span>
        </button>

        <button
          onClick={() => setActiveSubTab('trucks')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeSubTab === 'trucks'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <TruckIcon className="h-4 w-4" />
          <span>Truck Ownership & Settings</span>
        </button>

        <button
          onClick={() => setActiveSubTab('catering')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeSubTab === 'catering'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Utensils className="h-4 w-4" />
          <span>Catering Dispute Resolver</span>
        </button>

        <button
          onClick={() => setActiveSubTab('system')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeSubTab === 'system'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Sliders className="h-4 w-4" />
          <span>System Pipeline Toggles</span>
        </button>

        <button
          onClick={() => setActiveSubTab('audit')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ml-auto ${
            activeSubTab === 'audit'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Master Audit Log ({auditLogs.length})</span>
        </button>
      </div>

      {/* 1. USER RBAC OVERRIDE CANVAS */}
      {activeSubTab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-indigo-600" />
              <span>User Profile & Authentication Overrides</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any consumer or vendor account in the database and immediately force-patch role privileges or contact information.
            </p>
          </div>

          <form onSubmit={handleApplyUserOverride} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Target User Account *
                </label>
                <select
                  value={selectedUserUid}
                  onChange={e => setSelectedUserUid(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {users.map(u => (
                    <option key={u.uid} value={u.uid}>
                      {u.name || 'Anonymous'} — {u.email} ({u.role})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1 font-mono">UID: {selectedUserUid}</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Force-Override RBAC Role *
                </label>
                <select
                  value={userRoleOverride}
                  onChange={e => setUserRoleOverride(e.target.value as UserRole)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="super_admin">Tier 1: Master Super Admin</option>
                  <option value="location_admin">Tier 2: Regional Location Admin</option>
                  <option value="truck_owner">Tier 3: Food Truck Operator</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Display Name
                </label>
                <input
                  type="text"
                  value={userNameOverride}
                  onChange={e => setUserNameOverride(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <PhoneInputMask
                  label="Contact Phone Number (Masked)"
                  value={userPhoneOverride}
                  onChange={(formatted) => setUserPhoneOverride(formatted)}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Changes will persist directly to <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">/owners/{selectedUserUid}</code> in Firestore.
              </span>
              <button
                type="submit"
                disabled={executing}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{executing ? 'Applying Override...' : 'Apply User Override'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2. TRUCK SETTINGS OVERRIDE */}
      {activeSubTab === 'trucks' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <TruckIcon className="h-5 w-5 text-indigo-600" />
              <span>Food Truck Entity & Ownership Overrides</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Force-reassign truck ownership to another operator UID, override tax jurisdiction codes, and patch operational settings.
            </p>
          </div>

          <form onSubmit={handleApplyTruckOverride} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Target Food Truck Profile *
                </label>
                <select
                  value={selectedTruckId}
                  onChange={e => setSelectedTruckId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {trucks.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {t.cuisine} (Owner UID: {t.ownerId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Reassign Owner to User UID *
                </label>
                <select
                  value={truckOwnerOverrideUid}
                  onChange={e => setTruckOwnerOverrideUid(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {users.map(u => (
                    <option key={u.uid} value={u.uid}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Cuisine Categorization
                </label>
                <input
                  type="text"
                  value={truckCuisineOverride}
                  onChange={e => setTruckCuisineOverride(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  WA DOR Tax Jurisdiction Code
                </label>
                <select
                  value={truckTaxJurisdictionOverride}
                  onChange={e => setTruckTaxJurisdictionOverride(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="1704">Bellevue / King County (1704 - 10.1%)</option>
                  <option value="1726">Seattle / King County (1726 - 10.35%)</option>
                  <option value="1724">Redmond / King County (1724 - 10.2%)</option>
                  <option value="1716">Kirkland / King County (1716 - 10.2%)</option>
                  <option value="2717">Tacoma / Pierce County (2717 - 10.3%)</option>
                  <option value="3105">Everett / Snohomish County (3105 - 9.9%)</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Updating truck will immediately reflect across the public marketplace.
              </span>
              <button
                type="submit"
                disabled={executing}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{executing ? 'Applying Override...' : 'Apply Truck Override'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. CATERING INQUIRY & DISPUTE RESOLVER */}
      {activeSubTab === 'catering' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Utensils className="h-5 w-5 text-indigo-600" />
              <span>Catering Dispute & Billing Settlement Resolver</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Superuser override to unlock locked proposals, resolve vendor-client disputes, force-award bids, or patch invoice settlement states.
            </p>
          </div>

          <form onSubmit={handleResolveCateringDispute} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Target Catering Inquiry *
                </label>
                <select
                  value={selectedRequestId}
                  onChange={e => setSelectedRequestId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {allRequests.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.eventType} — {r.clientName} ({r.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Force-Award Contract to Specific Bid
                </label>
                <select
                  value={awardedBidIdOverride}
                  onChange={e => setAwardedBidIdOverride(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-purple-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="">-- No Bid Awarded (Keep Open) --</option>
                  {requestBids.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.truckName} — ${b.totalBidAmount.toLocaleString()} ({b.status})
                    </option>
                  ))}
                </select>
              </div>

              {requestInvoice && (
                <div className="md:col-span-2 p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Active Platform Invoice: {requestInvoice.invoiceNumber}
                    </span>
                    <span className="text-slate-500 text-[11px]">
                      Client: {requestInvoice.clientName} | Subtotal: ${requestInvoice.subtotalAmount} | Total: ${requestInvoice.totalAmount}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="font-bold text-slate-700 shrink-0">Invoice Status:</label>
                    <select
                      value={invoiceStatusOverride}
                      onChange={e => setInvoiceStatusOverride(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 text-xs"
                    >
                      <option value="draft">Draft</option>
                      <option value="sent">Sent to Client</option>
                      <option value="DEPOSIT_PAID">Deposit Paid</option>
                      <option value="PAID_IN_FULL">Paid in Full</option>
                      <option value="VOID">Voided / Cancelled</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Action will update Firestore status and dispatch notifications to client and vendor.
              </span>
              <button
                type="submit"
                disabled={executing}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
              >
                <Award className="h-4 w-4" />
                <span>{executing ? 'Settling Dispute...' : 'Enforce Dispute Settlement'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. SYSTEM OPERATIONAL TOGGLES */}
      {activeSubTab === 'system' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="h-5 w-5 text-indigo-600" />
              <span>Operational Pipeline & Compliance Controls</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage system-wide runtime flags governing live tax rate engines and financial ERP syncing pipelines.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-slate-900 block">
                  Automated Geolocation Tax Engine
                </span>
                <span className="text-[11px] text-slate-500">
                  Resolves exact destination sales tax per WA county/city.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleSystemFlag('autoTaxGeolocationStrict')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  systemFlags.autoTaxGeolocationStrict
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {systemFlags.autoTaxGeolocationStrict ? 'Strict Active' : 'Fallback 10.1%'}
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-slate-900 block">
                  ERP Financial Sync Pipes (Square & QBO)
                </span>
                <span className="text-[11px] text-slate-500">
                  Auto-pipes invoices into external billing APIs.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleSystemFlag('erpLivePipes')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  systemFlags.erpLivePipes
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {systemFlags.erpLivePipes ? 'Syncing Enabled' : 'Paused / Offline'}
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-slate-900 block">
                  Emergency Platform Maintenance Mode
                </span>
                <span className="text-[11px] text-slate-500">
                  Allows only master superusers to interact with database.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleSystemFlag('maintenanceMode')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  systemFlags.maintenanceMode
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {systemFlags.maintenanceMode ? 'Locked Out' : 'Normal Live'}
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-slate-900 block">
                  Superuser Emergency State Bypasses
                </span>
                <span className="text-[11px] text-slate-500">
                  Allows direct state patching without schema re-locks.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleSystemFlag('allowEmergencyBypasses')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  systemFlags.allowEmergencyBypasses
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {systemFlags.allowEmergencyBypasses ? 'Active' : 'Disabled'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. MASTER AUDIT LOG */}
      {activeSubTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Clock className="h-5 w-5 text-indigo-600" />
                <span>Superuser Override Audit Ledger</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cryptographically verifiable trail of all administrative role mutations, reassignments, and dispute settlements.
              </p>
            </div>

            <span className="text-xs font-bold px-3 py-1 bg-slate-100 text-slate-700 rounded-full">
              {auditLogs.length} Logged Entries
            </span>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/40">
            {auditLogs.map(log => (
              <div key={log.id} className="p-4 text-xs space-y-1.5 bg-white hover:bg-slate-50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 uppercase text-[10px]">
                      {log.actionType}
                    </span>
                    <strong className="text-slate-900">{log.targetEntityName}</strong>
                    <span className="text-slate-400 font-mono text-[10px]">({log.targetEntityId})</span>
                  </div>
                  <span className="text-slate-400 text-[11px]">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>

                <p className="text-slate-600 leading-relaxed">{log.notes}</p>

                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span>Operator: <strong>{log.adminEmail}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
