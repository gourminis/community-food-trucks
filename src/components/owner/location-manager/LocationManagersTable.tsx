import React, { useState, useMemo } from 'react';
import { 
  Users, Search, ShieldCheck, MapPin, UserX, Trash2, Edit2, 
  CheckCircle2, AlertTriangle, Plus, X, RefreshCw, Mail, Phone,
  Check, UserCheck, ShieldAlert, ArrowRight, Building2
} from 'lucide-react';
import { UserProfile, Location, UserRole } from '../../../types';
import { userService } from '../../../services/userService';

interface LocationManagersTableProps {
  users: UserProfile[];
  locations: Location[];
  onRefreshData: () => Promise<void>;
  onShowNotification: (type: 'success' | 'error', message: string) => void;
}

export function LocationManagersTable({
  users,
  locations,
  onRefreshData,
  onShowNotification
}: LocationManagersTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedManagerForAssign, setSelectedManagerForAssign] = useState<UserProfile | null>(null);
  const [assignedLocationsDraft, setAssignedLocationsDraft] = useState<string[]>([]);
  const [isSavingAssign, setIsSavingAssign] = useState(false);

  // Deletion modal state
  const [managerToDelete, setManagerToDelete] = useState<UserProfile | null>(null);
  const [managerDeleteMode, setManagerDeleteMode] = useState<'demote' | 'purge'>('demote');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingManager, setIsDeletingManager] = useState(false);

  // Add / Promote Manager modal state
  const [isAddManagerModalOpen, setIsAddManagerModalOpen] = useState(false);
  const [selectedUserToPromote, setSelectedUserToPromote] = useState<string>('');
  const [promoteLocationsDraft, setPromoteLocationsDraft] = useState<string[]>([]);
  const [isPromoting, setIsPromoting] = useState(false);

  // Filter users who are Location Admins or Super Admins
  const locationManagers = useMemo(() => {
    return users.filter(u => u.role === 'location_admin' || u.role === 'super_admin');
  }, [users]);

  const nonManagers = useMemo(() => {
    return users.filter(u => u.role !== 'location_admin' && u.role !== 'super_admin');
  }, [users]);

  // Search filtered list
  const filteredManagers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return locationManagers;
    return locationManagers.filter(m => 
      (m.name && m.name.toLowerCase().includes(q)) ||
      (m.email && m.email.toLowerCase().includes(q)) ||
      (m.phone && m.phone.toLowerCase().includes(q)) ||
      (m.assignedLocations && m.assignedLocations.some(locId => {
        const loc = locations.find(l => l.id === locId);
        return loc && loc.name.toLowerCase().includes(q);
      }))
    );
  }, [locationManagers, searchQuery, locations]);

  // Open assignment editor for a manager
  const handleOpenAssignModal = (manager: UserProfile) => {
    setSelectedManagerForAssign(manager);
    setAssignedLocationsDraft(manager.assignedLocations || []);
  };

  // Toggle location assignment in draft
  const handleToggleLocationDraft = (locationId: string) => {
    setAssignedLocationsDraft(prev => 
      prev.includes(locationId) 
        ? prev.filter(id => id !== locationId) 
        : [...prev, locationId]
    );
  };

  // Save location assignments
  const handleSaveAssignments = async () => {
    if (!selectedManagerForAssign) return;
    setIsSavingAssign(true);
    try {
      await userService.updateUserRole(
        selectedManagerForAssign.uid,
        selectedManagerForAssign.role,
        assignedLocationsDraft
      );
      onShowNotification('success', `Updated hub assignments for ${selectedManagerForAssign.name || selectedManagerForAssign.email}`);
      setSelectedManagerForAssign(null);
      await onRefreshData();
    } catch (err: any) {
      onShowNotification('error', `Failed to update assignments: ${err.message}`);
    } finally {
      setIsSavingAssign(false);
    }
  };

  // Execute Manager Deletion / Demotion
  const handleExecuteDeleteManager = async () => {
    if (!managerToDelete) return;
    setIsDeletingManager(true);
    try {
      if (managerDeleteMode === 'demote') {
        // Demote to food truck owner and strip location assignments
        await userService.updateUserRole(managerToDelete.uid, 'truck_owner', []);
        onShowNotification('success', `Removed Location Manager role from ${managerToDelete.name || managerToDelete.email}. User has been demoted to Food Truck Owner.`);
      } else {
        // Permanent profile purge
        if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
          onShowNotification('error', 'Please type DELETE to confirm permanent account purge.');
          setIsDeletingManager(false);
          return;
        }
        await userService.deleteUserProfile(managerToDelete.uid);
        onShowNotification('success', `Permanently deleted user account ${managerToDelete.name || managerToDelete.email}.`);
      }
      setManagerToDelete(null);
      setDeleteConfirmText('');
      await onRefreshData();
    } catch (err: any) {
      onShowNotification('error', `Action failed: ${err.message}`);
    } finally {
      setIsDeletingManager(false);
    }
  };

  // Promote User to Location Manager
  const handlePromoteUser = async () => {
    if (!selectedUserToPromote) {
      onShowNotification('error', 'Please select a user to promote.');
      return;
    }
    setIsPromoting(true);
    try {
      await userService.updateUserRole(selectedUserToPromote, 'location_admin', promoteLocationsDraft);
      const promotedUser = users.find(u => u.uid === selectedUserToPromote);
      onShowNotification('success', `Successfully granted Location Manager role to ${promotedUser?.name || promotedUser?.email}.`);
      setIsAddManagerModalOpen(false);
      setSelectedUserToPromote('');
      setPromoteLocationsDraft([]);
      await onRefreshData();
    } catch (err: any) {
      onShowNotification('error', `Failed to promote user: ${err.message}`);
    } finally {
      setIsPromoting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Action Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
              Staff &amp; On-Site Leads
            </span>
            <span className="text-xs text-slate-500 font-medium">
              {locationManagers.length} Total Location Managers
            </span>
          </div>
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            Location Managers Directory
          </h3>
          <p className="text-xs text-slate-500 max-w-xl">
            Assign designated coordinators to manage daily check-ins, spot allocations, and physical site logistics. Super Admins have unrestricted control to reassign or delete managers.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsAddManagerModalOpen(true)}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>+ Assign New Manager</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-xs">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search managers by name, email, phone, or assigned location..."
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Managers Master Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 text-[11px] font-black uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5">Manager Profile</th>
                <th className="px-5 py-3.5">Authorization Role</th>
                <th className="px-5 py-3.5">Assigned Food Truck Hubs</th>
                <th className="px-5 py-3.5">Contact Details</th>
                <th className="px-5 py-3.5 text-right">Super Admin Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredManagers.map((manager) => {
                const isSuper = manager.role === 'super_admin';
                const assignedLocs = (manager.assignedLocations || [])
                  .map(locId => locations.find(l => l.id === locId))
                  .filter(Boolean) as Location[];

                return (
                  <tr key={manager.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-850/50 transition-colors">
                    {/* Manager Profile */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                          {manager.name ? manager.name.charAt(0).toUpperCase() : manager.email.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <strong className="text-slate-900 dark:text-white font-bold block truncate">
                            {manager.name || 'Unnamed Manager'}
                          </strong>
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

                    {/* Assigned Locations */}
                    <td className="px-5 py-4">
                      {isSuper ? (
                        <span className="text-[11px] text-purple-700 dark:text-purple-300 font-bold bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded-md border border-purple-200/50">
                          Global Authority (All {locations.length} Hubs)
                        </span>
                      ) : assignedLocs.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-w-sm">
                          {assignedLocs.map(loc => (
                            <span
                              key={loc.id}
                              className="inline-flex items-center gap-1 text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded-lg font-medium border border-slate-200 dark:border-slate-700"
                            >
                              <MapPin className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className="truncate max-w-[140px]">{loc.name}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 italic">
                          No hubs assigned yet
                        </span>
                      )}
                    </td>

                    {/* Contact Details */}
                    <td className="px-5 py-4 space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate max-w-[160px]">{manager.email}</span>
                      </div>
                      {manager.phone && (
                        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{manager.phone}</span>
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {/* Assign Hubs */}
                        <button
                          type="button"
                          onClick={() => handleOpenAssignModal(manager)}
                          className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl transition-colors flex items-center gap-1 cursor-pointer border border-slate-200 dark:border-slate-700"
                          title="Assign or unassign food truck hub locations"
                        >
                          <Building2 className="w-3.5 h-3.5 text-blue-500" />
                          <span>Hubs ({manager.assignedLocations?.length || 0})</span>
                        </button>

                        {/* Delete / Demote Manager */}
                        <button
                          type="button"
                          onClick={() => {
                            setManagerToDelete(manager);
                            setManagerDeleteMode('demote');
                            setDeleteConfirmText('');
                          }}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-rose-200"
                          title="Delete or demote Location Manager"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredManagers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400 italic">
                    No location managers found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ASSIGN HUBS MODAL */}
      {selectedManagerForAssign && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Assign Food Truck Hubs
                </h3>
                <p className="text-xs text-slate-500">
                  Manager: <strong>{selectedManagerForAssign.name || selectedManagerForAssign.email}</strong>
                </p>
              </div>
              <button
                onClick={() => setSelectedManagerForAssign(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-80 overflow-y-auto space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                Select Regional Locations ({assignedLocationsDraft.length} assigned):
              </span>
              {locations.map(loc => {
                const isAssigned = assignedLocationsDraft.includes(loc.id);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => handleToggleLocationDraft(loc.id)}
                    className={`w-full p-3 rounded-2xl border text-left text-xs transition-all flex items-center justify-between cursor-pointer ${
                      isAssigned
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-950 dark:text-blue-100 font-bold'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <div className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                        isAssigned ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600'
                      }`}>
                        {isAssigned && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <div className="truncate">
                        <span className="font-bold block truncate">{loc.name}</span>
                        <span className="text-[10px] text-slate-400 font-normal truncate">{loc.address}</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-black uppercase text-slate-400 ml-2">
                      {loc.zone || 'Hub'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedManagerForAssign(null)}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAssignments}
                disabled={isSavingAssign}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer shadow-xs"
              >
                {isSavingAssign ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Hub Assignments</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE / DEMOTE MANAGER MODAL */}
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
                    Manage / Delete Location Manager
                  </h3>
                  <p className="text-xs text-slate-500 truncate max-w-xs">
                    {managerToDelete.name || managerToDelete.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setManagerToDelete(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setManagerDeleteMode('demote')}
                  className={`py-2 px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    managerDeleteMode === 'demote'
                      ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <UserX className="w-4 h-4" />
                  <span>Demote / Revoke Role</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManagerDeleteMode('purge')}
                  className={`py-2 px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    managerDeleteMode === 'purge'
                      ? 'bg-white dark:bg-slate-700 text-rose-700 dark:text-rose-300 shadow-xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Purge Account</span>
                </button>
              </div>

              {managerDeleteMode === 'demote' ? (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-4 text-amber-900 dark:text-amber-200 space-y-2">
                  <div className="flex items-center gap-2 font-bold">
                    <UserCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Recommended: Revoke Manager Privileges</span>
                  </div>
                  <p className="leading-relaxed">
                    This strips the Location Manager role and clears all hub assignments from <strong>{managerToDelete.name || managerToDelete.email}</strong>, returning their account to a standard user role.
                  </p>
                </div>
              ) : (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/80 rounded-2xl p-4 text-rose-900 dark:text-rose-200 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Permanent User Profile Deletion</span>
                  </div>
                  <p className="leading-relaxed">
                    This will permanently delete the user's account and profile document from Firestore.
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
                disabled={isDeletingManager}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDeleteManager}
                disabled={isDeletingManager || (managerDeleteMode === 'purge' && deleteConfirmText.trim().toUpperCase() !== 'DELETE')}
                className={`px-5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
                  managerDeleteMode === 'demote'
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    : 'bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 disabled:cursor-not-allowed'
                }`}
              >
                {isDeletingManager ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : managerDeleteMode === 'demote' ? (
                  <>
                    <UserX className="w-3.5 h-3.5" />
                    <span>Revoke Manager Role</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete User Account</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / PROMOTE MANAGER MODAL */}
      {isAddManagerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Assign New Location Manager
                </h3>
                <p className="text-xs text-slate-500">
                  Select an existing registered user to grant Location Admin authority.
                </p>
              </div>
              <button
                onClick={() => setIsAddManagerModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Select User */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select User Account:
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

              {/* Initial Assigned Locations */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Initial Assigned Locations ({promoteLocationsDraft.length}):
                </label>
                <div className="max-h-48 overflow-y-auto space-y-1.5 border border-slate-200 dark:border-slate-800 rounded-2xl p-2">
                  {locations.map(loc => {
                    const isChecked = promoteLocationsDraft.includes(loc.id);
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => setPromoteLocationsDraft(prev =>
                          prev.includes(loc.id) ? prev.filter(id => id !== loc.id) : [...prev, loc.id]
                        )}
                        className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between cursor-pointer transition-colors ${
                          isChecked ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 font-bold' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <div className={`w-3.5 h-3.5 rounded-md border flex items-center justify-center ${
                            isChecked ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600'
                          }`}>
                            {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                          <span className="truncate">{loc.name}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 uppercase">{loc.zone}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsAddManagerModalOpen(false)}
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
                    <span>Grant Location Manager Role</span>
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
