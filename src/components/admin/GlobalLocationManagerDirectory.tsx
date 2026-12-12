import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, Search, ShieldCheck, MapPin, UserX, Trash2, Edit2, 
  CheckCircle2, AlertTriangle, Plus, X, RefreshCw, Mail, Phone,
  Check, UserCheck, ShieldAlert, ArrowRight, Building2, Star,
  Layers, ArrowRightLeft, Shield, Sparkles, Filter, ChevronRight
} from 'lucide-react';
import { UserProfile, Location, UserRole } from '../../types';
import { userService } from '../../services/userService';
import { locationService } from '../../services/locationService';
import { useAuth } from '../../firebase';

interface GlobalLocationManagerDirectoryProps {
  onShowNotification?: (type: 'success' | 'error', message: string) => void;
}

export function GlobalLocationManagerDirectory({
  onShowNotification
}: GlobalLocationManagerDirectoryProps) {
  const { currentUser, isSuperAdmin } = useAuth();

  // Data states
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<'all' | 'location_admin' | 'super_admin'>('all');
  const [selectedCoverageFilter, setSelectedCoverageFilter] = useState<'all' | 'has_primary' | 'has_co' | 'unassigned'>('all');

  // Modal 1: Hub Ownership & Co-Manager Assignment
  const [managerForHubAssignment, setManagerForHubAssignment] = useState<UserProfile | null>(null);
  const [primaryHubsDraft, setPrimaryHubsDraft] = useState<string[]>([]);
  const [coManagedHubsDraft, setCoManagedHubsDraft] = useState<string[]>([]);
  const [isSavingHubs, setIsSavingHubs] = useState(false);

  // Modal 2: Delete Account with Successor Handover
  const [managerToDelete, setManagerToDelete] = useState<UserProfile | null>(null);
  const [deleteActionType, setDeleteActionType] = useState<'demote' | 'purge'>('demote');
  const [successorManagerUid, setSuccessorManagerUid] = useState<string>('super_admin');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isExecutingDelete, setIsExecutingDelete] = useState(false);

  // Modal 3: Add / Promote User to Location Manager
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [selectedUserToPromote, setSelectedUserToPromote] = useState<string>('');
  const [promotePrimaryHubsDraft, setPromotePrimaryHubsDraft] = useState<string[]>([]);
  const [promoteCoHubsDraft, setPromoteCoHubsDraft] = useState<string[]>([]);
  const [isPromoting, setIsPromoting] = useState(false);

  // Local notification fallback
  const [localFeedback, setLocalFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    loadDirectoryData();
  }, []);

  const showNotify = (type: 'success' | 'error', message: string) => {
    if (onShowNotification) {
      onShowNotification(type, message);
    } else {
      setLocalFeedback({ type, message });
      setTimeout(() => setLocalFeedback(null), 4000);
    }
  };

  const loadDirectoryData = async () => {
    setLoading(true);
    try {
      const [allUsers, allLocations] = await Promise.all([
        userService.getAllUsers(),
        locationService.getAllLocations({ includeArchived: true })
      ]);
      setUsers(allUsers);
      setLocations(allLocations);
    } catch (err: any) {
      console.error('Failed to load directory data:', err);
      showNotify('error', `Failed to load location managers: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Location Managers and Admins
  const locationManagers = useMemo(() => {
    return users.filter(u => u.role === 'location_admin' || u.role === 'super_admin');
  }, [users]);

  const nonManagers = useMemo(() => {
    return users.filter(u => u.role !== 'location_admin' && u.role !== 'super_admin');
  }, [users]);

  // Derived Hub Ownership mappings
  const getPrimaryHubsForManager = (managerUid: string): Location[] => {
    return locations.filter(loc => 
      loc.managerUserId === managerUid || 
      loc.primaryManagerUid === managerUid ||
      loc.assignedAdminUid === managerUid
    );
  };

  const getCoManagedHubsForManager = (managerUid: string): Location[] => {
    return locations.filter(loc => {
      const isPrimary = loc.managerUserId === managerUid || loc.primaryManagerUid === managerUid;
      const isCo = Array.isArray(loc.coManagerUserIds) && loc.coManagerUserIds.includes(managerUid);
      const inProfileAssigned = (users.find(u => u.uid === managerUid)?.assignedLocations || []).includes(loc.id);
      return !isPrimary && (isCo || inProfileAssigned);
    });
  };

  // Filtered Managers list
  const filteredManagers = useMemo(() => {
    return locationManagers.filter(manager => {
      const q = searchQuery.toLowerCase().trim();
      const primaryHubs = getPrimaryHubsForManager(manager.uid);
      const coHubs = getCoManagedHubsForManager(manager.uid);

      const matchesSearch = !q ||
        (manager.name && manager.name.toLowerCase().includes(q)) ||
        (manager.email && manager.email.toLowerCase().includes(q)) ||
        (manager.phone && manager.phone.toLowerCase().includes(q)) ||
        manager.uid.toLowerCase().includes(q) ||
        primaryHubs.some(h => h.name.toLowerCase().includes(q) || (h.zone && h.zone.toLowerCase().includes(q))) ||
        coHubs.some(h => h.name.toLowerCase().includes(q) || (h.zone && h.zone.toLowerCase().includes(q)));

      const matchesRole = selectedRoleFilter === 'all' || manager.role === selectedRoleFilter;

      let matchesCoverage = true;
      if (selectedCoverageFilter === 'has_primary') {
        matchesCoverage = primaryHubs.length > 0;
      } else if (selectedCoverageFilter === 'has_co') {
        matchesCoverage = coHubs.length > 0;
      } else if (selectedCoverageFilter === 'unassigned') {
        matchesCoverage = primaryHubs.length === 0 && coHubs.length === 0 && manager.role !== 'super_admin';
      }

      return matchesSearch && matchesRole && matchesCoverage;
    });
  }, [locationManagers, searchQuery, selectedRoleFilter, selectedCoverageFilter, locations]);

  // Open Hub Assignment Editor
  const handleOpenHubAssignment = (manager: UserProfile) => {
    setManagerForHubAssignment(manager);
    const primary = getPrimaryHubsForManager(manager.uid).map(l => l.id);
    const co = getCoManagedHubsForManager(manager.uid).map(l => l.id);
    setPrimaryHubsDraft(primary);
    setCoManagedHubsDraft(co);
  };

  // Toggle Primary Hub Draft
  const handleTogglePrimaryDraft = (locationId: string) => {
    if (primaryHubsDraft.includes(locationId)) {
      setPrimaryHubsDraft(prev => prev.filter(id => id !== locationId));
    } else {
      setPrimaryHubsDraft(prev => [...prev, locationId]);
      // Remove from co-managed if making primary
      setCoManagedHubsDraft(prev => prev.filter(id => id !== locationId));
    }
  };

  // Toggle Co-Managed Hub Draft
  const handleToggleCoManagedDraft = (locationId: string) => {
    if (coManagedHubsDraft.includes(locationId)) {
      setCoManagedHubsDraft(prev => prev.filter(id => id !== locationId));
    } else {
      setCoManagedHubsDraft(prev => [...prev, locationId]);
      // Remove from primary if making co-manager
      setPrimaryHubsDraft(prev => prev.filter(id => id !== locationId));
    }
  };

  // Save Hub Assignments & Primary Ownership
  const handleSaveHubAssignments = async () => {
    if (!managerForHubAssignment) return;
    setIsSavingHubs(true);
    try {
      const managerUid = managerForHubAssignment.uid;

      for (const loc of locations) {
        const isSelectedPrimary = primaryHubsDraft.includes(loc.id);
        const isSelectedCo = coManagedHubsDraft.includes(loc.id);

        const currentPrimary = loc.managerUserId || loc.primaryManagerUid;
        const currentCo = Array.isArray(loc.coManagerUserIds) ? loc.coManagerUserIds : [];

        let nextPrimary: string | null | undefined = currentPrimary;
        let nextCo = [...currentCo];

        if (isSelectedPrimary) {
          nextPrimary = managerUid;
          nextCo = nextCo.filter(id => id !== managerUid);
        } else if (currentPrimary === managerUid) {
          nextPrimary = null;
        }

        if (isSelectedCo) {
          if (!nextCo.includes(managerUid)) nextCo.push(managerUid);
        } else {
          nextCo = nextCo.filter(id => id !== managerUid);
        }

        if (nextPrimary !== currentPrimary || JSON.stringify(nextCo) !== JSON.stringify(currentCo)) {
          await userService.updateLocationManagerAssignments(loc.id, nextPrimary || null, nextCo);
        }
      }

      // Update user profile assignedLocations
      const allAssigned = Array.from(new Set([...primaryHubsDraft, ...coManagedHubsDraft]));
      await userService.updateUserRole(managerUid, managerForHubAssignment.role, allAssigned);

      showNotify('success', `Updated hub ownership & co-manager assignments for ${managerForHubAssignment.name || managerForHubAssignment.email}.`);
      setManagerForHubAssignment(null);
      await loadDirectoryData();
    } catch (err: any) {
      console.error('Save hub assignments error:', err);
      showNotify('error', `Failed to save assignments: ${err.message}`);
    } finally {
      setIsSavingHubs(false);
    }
  };

  // Execute Deletion with Successor Reassignment
  const handleExecuteDelete = async () => {
    if (!managerToDelete) return;
    setIsExecutingDelete(true);

    try {
      const managerUid = managerToDelete.uid;
      const managerName = managerToDelete.name || managerToDelete.email;

      if (deleteActionType === 'demote') {
        // Demote user to food truck owner and unassign from hubs
        const res = await userService.deleteManagerAndTransferHubs(
          managerUid, 
          successorManagerUid === 'super_admin' ? currentUser?.uid : (successorManagerUid || undefined)
        );
        // Re-create as truck owner
        await userService.updateUserRole(managerUid, 'truck_owner', []);
        showNotify('success', `Revoked manager privileges for ${managerName} and transferred ${res.transferredHubs} hubs.`);
      } else {
        // Permanent user account purge with successor transfer
        if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
          showNotify('error', 'Please type DELETE to confirm permanent account deletion.');
          setIsExecutingDelete(false);
          return;
        }

        const targetSuccessor = successorManagerUid === 'super_admin' ? currentUser?.uid : (successorManagerUid || undefined);
        const res = await userService.deleteManagerAndTransferHubs(managerUid, targetSuccessor);
        showNotify('success', `Permanently purged user ${managerName} and safely transferred ${res.transferredHubs} hubs.`);
      }

      setManagerToDelete(null);
      setDeleteConfirmText('');
      await loadDirectoryData();
    } catch (err: any) {
      console.error('Delete manager error:', err);
      showNotify('error', `Failed to execute deletion: ${err.message}`);
    } finally {
      setIsExecutingDelete(false);
    }
  };

  // Promote New Location Manager
  const handlePromoteUser = async () => {
    if (!selectedUserToPromote) {
      showNotify('error', 'Please select a registered user to promote.');
      return;
    }
    setIsPromoting(true);

    try {
      const targetUser = users.find(u => u.uid === selectedUserToPromote);
      const allAssigned = Array.from(new Set([...promotePrimaryHubsDraft, ...promoteCoHubsDraft]));

      // 1. Update user role
      await userService.updateUserRole(selectedUserToPromote, 'location_admin', allAssigned);

      // 2. Assign primary and co-managed hubs on location docs
      for (const locId of promotePrimaryHubsDraft) {
        const loc = locations.find(l => l.id === locId);
        const currentCo = Array.isArray(loc?.coManagerUserIds) ? loc!.coManagerUserIds : [];
        await userService.updateLocationManagerAssignments(locId, selectedUserToPromote, currentCo.filter(id => id !== selectedUserToPromote));
      }

      for (const locId of promoteCoHubsDraft) {
        const loc = locations.find(l => l.id === locId);
        const currentPrimary = loc?.managerUserId || loc?.primaryManagerUid || null;
        const currentCo = Array.isArray(loc?.coManagerUserIds) ? loc!.coManagerUserIds : [];
        if (!currentCo.includes(selectedUserToPromote)) {
          await userService.updateLocationManagerAssignments(locId, currentPrimary, [...currentCo, selectedUserToPromote]);
        }
      }

      showNotify('success', `Granted Location Manager authority to ${targetUser?.name || targetUser?.email}.`);
      setIsPromoteModalOpen(false);
      setSelectedUserToPromote('');
      setPromotePrimaryHubsDraft([]);
      setPromoteCoHubsDraft([]);
      await loadDirectoryData();
    } catch (err: any) {
      console.error('Promote error:', err);
      showNotify('error', `Failed to promote user: ${err.message}`);
    } finally {
      setIsPromoting(false);
    }
  };

  // Summary Metrics
  const totalManagersCount = locationManagers.length;
  const hubsWithPrimaryCount = locations.filter(l => l.managerUserId || l.primaryManagerUid).length;
  const unassignedHubsCount = locations.filter(l => !l.managerUserId && !l.primaryManagerUid).length;

  return (
    <div className="space-y-6">
      {/* Feedback Alert */}
      {localFeedback && (
        <div className={`p-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between transition-all shadow-xs ${
          localFeedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800' 
            : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800'
        }`}>
          <div className="flex items-center gap-2.5">
            {localFeedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
            )}
            <span>{localFeedback.message}</span>
          </div>
          <button onClick={() => setLocalFeedback(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* EXECUTIVE HEADER & KPI CARDS */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                Staff &amp; Site Leadership
              </span>
              <span className="text-xs font-bold text-slate-500">
                Global Administration Matrix
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Global Location Manager Directory
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl mt-1 leading-relaxed">
              Super Admin console to manage on-site administrators, assign Primary and Co-Manager hub ownership, transfer physical site responsibilities, and delete accounts safely.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadDirectoryData}
              disabled={loading}
              className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-2xl text-xs transition-colors border border-slate-200 dark:border-slate-700 flex items-center gap-2 cursor-pointer shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Matrix</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPromoteModalOpen(true)}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl text-xs transition-all flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>+ Assign / Promote Manager</span>
            </button>
          </div>
        </div>

        {/* 4 KPI METRIC PILLS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5">
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Total Managers</span>
            <span className="text-xl font-black text-slate-900 dark:text-white mt-0.5 block">{totalManagersCount}</span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Total Hubs</span>
            <span className="text-xl font-black text-slate-900 dark:text-white mt-0.5 block">{locations.length}</span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">Primary Assigned</span>
            <span className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5 block">{hubsWithPrimaryCount}</span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 block">Unassigned Hubs</span>
            <span className="text-xl font-black text-amber-700 dark:text-amber-300 mt-0.5 block">{unassignedHubsCount}</span>
          </div>
        </div>
      </header>

      {/* FILTER & SEARCH TOOLBAR */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search manager name, email, phone, UID, or assigned hub location..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Role Filter */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-xs font-bold text-slate-400">Role:</span>
            <select
              value={selectedRoleFilter}
              onChange={(e) => setSelectedRoleFilter(e.target.value as any)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Roles ({locationManagers.length})</option>
              <option value="location_admin">Location Admins Only</option>
              <option value="super_admin">Master Site Admins</option>
            </select>
          </div>

          {/* Coverage Filter */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-xs font-bold text-slate-400">Hub Coverage:</span>
            <select
              value={selectedCoverageFilter}
              onChange={(e) => setSelectedCoverageFilter(e.target.value as any)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Coverage</option>
              <option value="has_primary">Has Primary Hubs (⭐)</option>
              <option value="has_co">Has Co-Managed Hubs (👥)</option>
              <option value="unassigned">Unassigned Managers</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
          <span>Showing {filteredManagers.length} of {locationManagers.length} site administrators</span>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-bold">
              <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> Primary Manager
            </span>
            <span className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 font-bold">
              <Users className="w-3 h-3 text-blue-500" /> Co-Manager
            </span>
          </div>
        </div>
      </div>

      {/* MASTER DIRECTORY TABLE */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 text-[11px] font-black uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-4">Manager Profile</th>
                <th className="px-5 py-4">Authorization Role</th>
                <th className="px-5 py-4">Primary Managed Hubs (⭐)</th>
                <th className="px-5 py-4">Co-Managed Hubs (👥)</th>
                <th className="px-5 py-4">Contact Info</th>
                <th className="px-5 py-4 text-right">Super Admin Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredManagers.map((manager) => {
                const isSuper = manager.role === 'super_admin';
                const primaryHubs = getPrimaryHubsForManager(manager.uid);
                const coHubs = getCoManagedHubsForManager(manager.uid);
                const isCurrentSelf = manager.uid === currentUser?.uid;

                return (
                  <tr key={manager.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-850/50 transition-colors">
                    {/* Manager Profile */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                          {manager.name ? manager.name.charAt(0).toUpperCase() : manager.email.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <strong className="text-slate-900 dark:text-white font-bold block truncate">
                              {manager.name || 'Unnamed Manager'}
                            </strong>
                            {isCurrentSelf && (
                              <span className="text-[9px] font-black uppercase bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-1.5 py-0.2 rounded">
                                You
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 block truncate">{manager.email}</span>
                          <span className="text-[10px] text-slate-400 font-mono">UID: {manager.uid.slice(0, 10)}...</span>
                        </div>
                      </div>
                    </td>

                    {/* Authorization Role */}
                    <td className="px-5 py-4">
                      {isSuper ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Master Site Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          <MapPin className="w-3.5 h-3.5" />
                          Location Admin
                        </span>
                      )}
                    </td>

                    {/* Primary Managed Hubs */}
                    <td className="px-5 py-4">
                      {isSuper ? (
                        <span className="text-[11px] text-purple-700 dark:text-purple-300 font-bold bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded-md border border-purple-200/50">
                          Global Authority (All {locations.length} Hubs)
                        </span>
                      ) : primaryHubs.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-w-xs">
                          {primaryHubs.map(hub => (
                            <span
                              key={`prim-${hub.id}`}
                              className="inline-flex items-center gap-1 text-[11px] bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 px-2 py-0.5 rounded-lg font-bold border border-amber-300 dark:border-amber-800"
                            >
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" />
                              <span className="truncate max-w-[130px]">{hub.name}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">None assigned</span>
                      )}
                    </td>

                    {/* Co-Managed Hubs */}
                    <td className="px-5 py-4">
                      {isSuper ? (
                        <span className="text-[11px] text-slate-400 italic">—</span>
                      ) : coHubs.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-w-xs">
                          {coHubs.map(hub => (
                            <span
                              key={`co-${hub.id}`}
                              className="inline-flex items-center gap-1 text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded-lg font-medium border border-slate-200 dark:border-slate-700"
                            >
                              <Users className="w-3 h-3 text-blue-500 shrink-0" />
                              <span className="truncate max-w-[130px]">{hub.name}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">None</span>
                      )}
                    </td>

                    {/* Contact Details */}
                    <td className="px-5 py-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate max-w-[150px]">{manager.email}</span>
                      </div>
                      {manager.phone && (
                        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{manager.phone}</span>
                        </div>
                      )}
                    </td>

                    {/* Super Admin Actions */}
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {/* Assign / Reassign Hubs */}
                        <button
                          type="button"
                          onClick={() => handleOpenHubAssignment(manager)}
                          className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 dark:border-slate-700 shadow-2xs"
                          title="Reassign Primary and Co-Managed Locations"
                        >
                          <Building2 className="w-3.5 h-3.5 text-blue-500" />
                          <span>Assign Hubs</span>
                        </button>

                        {/* Delete Account with Handover */}
                        {!isCurrentSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              setManagerToDelete(manager);
                              setDeleteActionType('demote');
                              setSuccessorManagerUid('super_admin');
                              setDeleteConfirmText('');
                            }}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-rose-200"
                            title="Reassign hubs and delete manager"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredManagers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400 italic">
                    No site administrators or location managers found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: REASSIGN PRIMARY & CO-MANAGED HUBS */}
      {managerForHubAssignment && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Reassign Hub Ownership &amp; Co-Management
                </h3>
                <p className="text-xs text-slate-500">
                  Manager: <strong>{managerForHubAssignment.name || managerForHubAssignment.email}</strong>
                </p>
              </div>
              <button
                onClick={() => setManagerForHubAssignment(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 text-blue-950 dark:text-blue-200">
                <strong className="block font-bold mb-1">Dual-Tier Hub Management:</strong>
                <ul className="list-disc list-inside space-y-1">
                  <li><strong>Primary Manager (⭐):</strong> Principal on-site contact responsible for schedule oversight and dispute resolution.</li>
                  <li><strong>Co-Manager (👥):</strong> Support administrator authorized for daily check-ins and truck verification.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 block">
                  Select Regional Hubs ({locations.length} total):
                </span>

                <div className="space-y-2">
                  {locations.map(loc => {
                    const isPrimary = primaryHubsDraft.includes(loc.id);
                    const isCo = coManagedHubsDraft.includes(loc.id);

                    return (
                      <div
                        key={loc.id}
                        className={`p-3 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isPrimary
                            ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                            : isCo
                            ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700'
                            : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 dark:text-white block truncate">{loc.name}</span>
                          <span className="text-[10px] text-slate-400 block truncate">{loc.address} · {loc.zone}</span>
                        </div>

                        {/* Tier Selection Buttons */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Primary Button */}
                          <button
                            type="button"
                            onClick={() => handleTogglePrimaryDraft(loc.id)}
                            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1 cursor-pointer ${
                              isPrimary
                                ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-amber-100'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isPrimary ? 'fill-slate-950 text-slate-950' : 'text-amber-500'}`} />
                            <span>Primary</span>
                          </button>

                          {/* Co-Manager Button */}
                          <button
                            type="button"
                            onClick={() => handleToggleCoManagedDraft(loc.id)}
                            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1 cursor-pointer ${
                              isCo
                                ? 'bg-blue-600 text-white font-black shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-blue-100'
                            }`}
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>Co-Manager</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setManagerForHubAssignment(null)}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveHubAssignments}
                disabled={isSavingHubs}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer shadow-xs"
              >
                {isSavingHubs ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Assignments...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Hub Ownership</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: DELETE / DEMOTE WITH SUCCESSOR HANDOVER */}
      {managerToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/50 flex items-center justify-center">
                  <UserX className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Delete / Demote Location Manager
                  </h3>
                  <p className="text-xs text-slate-500 truncate max-w-xs">
                    {managerToDelete.name || managerToDelete.email}
                  </p>
                </div>
              </div>
              <button onClick={() => setManagerToDelete(null)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Choice: Demote vs Permanent Purge */}
              <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setDeleteActionType('demote')}
                  className={`py-2 px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    deleteActionType === 'demote'
                      ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Demote to Truck Owner</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteActionType('purge')}
                  className={`py-2 px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    deleteActionType === 'purge'
                      ? 'bg-white dark:bg-slate-700 text-rose-700 dark:text-rose-300 shadow-xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Purge User Account</span>
                </button>
              </div>

              {/* Successor Reassignment Selector */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  Successor Hub Reassignment Handover:
                </label>
                <p className="text-[11px] text-slate-500">
                  Select where active primary and co-managed hubs of this manager should be transferred:
                </p>
                <select
                  value={successorManagerUid}
                  onChange={(e) => setSuccessorManagerUid(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="super_admin">Transfer All Hubs to Master Super Admin ({currentUser?.email})</option>
                  {locationManagers
                    .filter(m => m.uid !== managerToDelete.uid)
                    .map(m => (
                      <option key={m.uid} value={m.uid}>
                        Transfer to: {m.name || 'Unnamed'} ({m.email})
                      </option>
                    ))}
                </select>
              </div>

              {deleteActionType === 'purge' && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/80 rounded-2xl p-4 text-rose-900 dark:text-rose-200 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Permanent Account Deletion</span>
                  </div>
                  <p className="leading-relaxed">
                    This will permanently purge the user's Firestore document. All active hubs will be safely transferred to the selected successor.
                  </p>
                  <div className="pt-2">
                    <label className="block text-[11px] font-bold text-rose-800 dark:text-rose-300 mb-1">
                      Type <span className="font-mono font-black text-rose-950 dark:text-white bg-rose-200/60 dark:bg-rose-900/60 px-1 py-0.5 rounded">DELETE</span> to confirm:
                    </label>
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      className="w-full bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setManagerToDelete(null)}
                disabled={isExecutingDelete}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={isExecutingDelete || (deleteActionType === 'purge' && deleteConfirmText.trim().toUpperCase() !== 'DELETE')}
                className={`px-5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
                  deleteActionType === 'demote'
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    : 'bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 disabled:cursor-not-allowed'
                }`}
              >
                {isExecutingDelete ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing Handover...</span>
                  </>
                ) : deleteActionType === 'demote' ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Demote &amp; Transfer Hubs</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Purge &amp; Transfer Hubs</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: PROMOTE / INVITE USER TO LOCATION MANAGER */}
      {isPromoteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Assign New Location Manager
                </h3>
                <p className="text-xs text-slate-500">
                  Select an existing registered user to grant Location Admin authority.
                </p>
              </div>
              <button onClick={() => setIsPromoteModalOpen(false)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Registered User:
                </label>
                <select
                  value={selectedUserToPromote}
                  onChange={(e) => setSelectedUserToPromote(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-900 dark:text-white font-medium"
                >
                  <option value="">-- Choose User --</option>
                  {nonManagers.map(u => (
                    <option key={u.uid} value={u.uid}>
                      {u.name || 'Unnamed'} ({u.email}) — Current Role: {u.role}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Assign Initial Hub Ownership:
                </label>
                <div className="max-h-56 overflow-y-auto space-y-2 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5">
                  {locations.map(loc => {
                    const isPrimary = promotePrimaryHubsDraft.includes(loc.id);
                    const isCo = promoteCoHubsDraft.includes(loc.id);

                    return (
                      <div
                        key={`promote-loc-${loc.id}`}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-850 flex items-center justify-between gap-2"
                      >
                        <div className="truncate">
                          <span className="font-bold block truncate">{loc.name}</span>
                          <span className="text-[10px] text-slate-400 truncate">{loc.zone}</span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (isPrimary) {
                                setPromotePrimaryHubsDraft(prev => prev.filter(id => id !== loc.id));
                              } else {
                                setPromotePrimaryHubsDraft(prev => [...prev, loc.id]);
                                setPromoteCoHubsDraft(prev => prev.filter(id => id !== loc.id));
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              isPrimary ? 'bg-amber-500 text-slate-950 font-black' : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            ⭐ Primary
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (isCo) {
                                setPromoteCoHubsDraft(prev => prev.filter(id => id !== loc.id));
                              } else {
                                setPromoteCoHubsDraft(prev => [...prev, loc.id]);
                                setPromotePrimaryHubsDraft(prev => prev.filter(id => id !== loc.id));
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              isCo ? 'bg-blue-600 text-white font-black' : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            👥 Co-Manager
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsPromoteModalOpen(false)}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePromoteUser}
                disabled={isPromoting || !selectedUserToPromote}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isPromoting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Promoting...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Grant Manager Authority</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
