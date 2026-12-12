import React, { useState } from 'react';
import { 
  AlertTriangle, 
  Trash2, 
  Filter, 
  Search, 
  CheckCircle2, 
  Clock, 
  ShieldAlert, 
  X, 
  Plus, 
  DollarSign, 
  Building2, 
  Truck as TruckIcon,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { SiteIncidentReport, Location, Truck, IncidentStatus, IncidentSeverity } from '../../types';

interface InfractionLogManagerProps {
  incidents: SiteIncidentReport[];
  locations: Location[];
  trucks: Truck[];
  onDeleteInfraction: (id: string) => Promise<void>;
  onUpdateStatus: (id: string, status: IncidentStatus, remediationAction?: string) => Promise<void>;
  onCreateInfraction: (infraction: Omit<SiteIncidentReport, 'id' | 'createdAt'>) => Promise<void>;
}

export const InfractionLogManager: React.FC<InfractionLogManagerProps> = ({
  incidents,
  locations,
  trucks,
  onDeleteInfraction,
  onUpdateStatus,
  onCreateInfraction
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  
  // Modals & states
  const [deleteTarget, setDeleteTarget] = useState<SiteIncidentReport | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [resolvingTarget, setResolvingTarget] = useState<SiteIncidentReport | null>(null);
  const [remediationText, setRemediationText] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newLocationId, setNewLocationId] = useState(locations[0]?.id || '');
  const [newTruckId, setNewTruckId] = useState(trucks[0]?.id || '');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<SiteIncidentReport['category']>('noise_violation');
  const [newSeverity, setNewSeverity] = useState<IncidentSeverity>('medium_notice');
  const [newDescription, setNewDescription] = useState('');
  const [newReportedBy, setNewReportedBy] = useState('Site Lead Inspector');
  const [createError, setCreateError] = useState('');

  // Filtered list
  const filteredIncidents = incidents.filter(inc => {
    const matchesSearch = 
      inc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inc.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (inc.truckName && inc.truckName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      inc.locationName.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || inc.status === statusFilter;
    const matchesLoc = locationFilter === 'all' || inc.locationId === locationFilter;

    return matchesSearch && matchesStatus && matchesLoc;
  });

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setIsDeleting(true);
      await onDeleteInfraction(deleteTarget.id);
      setDeleteTarget(null);
    } catch (e) {
      console.error('Failed to delete infraction:', e);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingTarget) return;
    try {
      setIsUpdating(true);
      await onUpdateStatus(resolvingTarget.id, 'remediated', remediationText);
      setResolvingTarget(null);
      setRemediationText('');
    } catch (e) {
      console.error('Failed to resolve infraction:', e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!newTitle.trim()) {
      setCreateError('Please enter an infraction title.');
      return;
    }
    if (!newDescription.trim()) {
      setCreateError('Please enter detailed infraction notes.');
      return;
    }

    const loc = locations.find(l => l.id === newLocationId);
    const trk = trucks.find(t => t.id === newTruckId);
    const today = new Date().toISOString().split('T')[0];
    const timeNow = new Date().toTimeString().slice(0, 5);

    try {
      await onCreateInfraction({
        locationId: newLocationId,
        locationName: loc?.name || 'Bellevue Hub',
        truckId: newTruckId || undefined,
        truckName: trk?.name || undefined,
        date: today,
        time: timeNow,
        category: newCategory,
        title: newTitle.trim(),
        description: newDescription.trim(),
        severity: newSeverity,
        status: 'open',
        reportedBy: newReportedBy.trim() || 'Site Supervisor'
      });
      setIsCreateOpen(false);
      setNewTitle('');
      setNewDescription('');
    } catch (e) {
      setCreateError('Failed to record infraction log. Please try again.');
    }
  };

  const getSeverityBadge = (sev: IncidentSeverity) => {
    switch (sev) {
      case 'high_suspension':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-200">HIGH / SUSPENSION</span>;
      case 'medium_notice':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800 border border-amber-200">MEDIUM NOTICE</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">VERBAL WARNING</span>;
    }
  };

  const getStatusBadge = (status: IncidentStatus) => {
    switch (status) {
      case 'remediated':
      case 'closed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            REMEDIATED
          </span>
        );
      case 'investigating':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            INVESTIGATING
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            OPEN VIOLATION
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center font-black">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Site Infraction & Violation Logs</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Monitor, resolve, or permanently delete compliance violations and acoustic/spill infractions across all municipal locations.
          </p>
        </div>

        <button
          id="btn-issue-new-infraction"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-xs transition-colors text-xs shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Record New Infraction</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="input-search-infractions"
            type="text"
            placeholder="Search infraction title, food truck, or location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-rose-500 focus:bg-white transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-bold text-slate-600">Status:</span>
            <select
              id="select-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Statuses ({incidents.length})</option>
              <option value="open">Open Only</option>
              <option value="remediated">Remediated Only</option>
              <option value="investigating">Investigating Only</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-bold text-slate-600">Location:</span>
            <select
              id="select-location-filter"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none cursor-pointer max-w-[160px] truncate"
            >
              <option value="all">All Locations</option>
              {locations.map(loc => (
                <option key={loc.id} value={loc.id}>{loc.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Infraction Data Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredIncidents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6 text-emerald-500" />
            </div>
            <h3 className="font-extrabold text-slate-800 text-base">No Infractions Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No violation records match your current search filters. All food truck units are operating within municipal guidelines.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Date & Time</th>
                  <th className="py-3.5 px-4">Location / Target</th>
                  <th className="py-3.5 px-4">Infraction Details</th>
                  <th className="py-3.5 px-4">Severity</th>
                  <th className="py-3.5 px-4">Status & Resolution</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredIncidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-4 px-4 whitespace-nowrap align-top">
                      <div className="font-extrabold text-slate-900">{inc.date}</div>
                      <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{inc.time}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-1">ID: {inc.id.slice(0, 10)}</div>
                    </td>

                    <td className="py-4 px-4 align-top whitespace-nowrap">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[180px]">{inc.locationName}</span>
                      </div>
                      {inc.truckName ? (
                        <div className="text-xs font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md inline-flex items-center gap-1 mt-1 border border-rose-100">
                          <TruckIcon className="w-3 h-3 text-rose-500" />
                          <span>{inc.truckName}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 italic mt-1">General Site Infraction</div>
                      )}
                    </td>

                    <td className="py-4 px-4 align-top max-w-xs sm:max-w-md">
                      <div className="font-black text-slate-900 text-xs mb-1">{inc.title}</div>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{inc.description}</p>
                      {inc.remediationAction && (
                        <div className="mt-2 bg-emerald-50/80 border border-emerald-200 text-emerald-900 p-2 rounded-xl text-[11px]">
                          <strong className="font-extrabold text-emerald-800">Remediation: </strong>
                          {inc.remediationAction}
                        </div>
                      )}
                    </td>

                    <td className="py-4 px-4 align-top whitespace-nowrap">
                      {getSeverityBadge(inc.severity)}
                      <div className="text-[10px] text-slate-400 mt-1.5 font-medium">By: {inc.reportedBy}</div>
                    </td>

                    <td className="py-4 px-4 align-top whitespace-nowrap">
                      <div>{getStatusBadge(inc.status)}</div>
                      {inc.status !== 'remediated' && inc.status !== 'closed' ? (
                        <button
                          id={`btn-resolve-infraction-${inc.id}`}
                          onClick={() => {
                            setResolvingTarget(inc);
                            setRemediationText(inc.remediationAction || '');
                          }}
                          className="mt-2 text-[11px] text-emerald-700 hover:text-emerald-800 font-bold underline flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Mark Resolved</span>
                        </button>
                      ) : (
                        inc.resolvedAt && (
                          <div className="text-[10px] text-emerald-600 font-medium mt-1">
                            Resolved: {inc.resolvedAt.slice(0, 10)}
                          </div>
                        )
                      )}
                    </td>

                    <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                      <button
                        id={`btn-delete-infraction-${inc.id}`}
                        onClick={() => setDeleteTarget(inc)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 rounded-xl transition-all shadow-2xs cursor-pointer"
                        title="Delete Infraction Log"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CONFIRMATION MODAL FOR DELETION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center font-bold">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">Delete Infraction Log</h3>
                <p className="text-xs text-slate-500 font-medium">Permanent Record Removal</p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-2">
              <div className="flex justify-between text-slate-700 font-semibold">
                <span>Violation Title:</span>
                <span className="font-extrabold text-slate-900">{deleteTarget.title}</span>
              </div>
              <div className="flex justify-between text-slate-700 font-semibold">
                <span>Location:</span>
                <span className="text-slate-900">{deleteTarget.locationName}</span>
              </div>
              {deleteTarget.truckName && (
                <div className="flex justify-between text-slate-700 font-semibold">
                  <span>Food Truck:</span>
                  <span className="text-rose-700 font-bold">{deleteTarget.truckName}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-700 font-semibold">
                <span>Date Logged:</span>
                <span className="text-slate-900">{deleteTarget.date} ({deleteTarget.time})</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              Are you sure you want to permanently delete this infraction record? This action removes the entry from the compliance database and cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                id="btn-cancel-delete"
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="btn-confirm-delete"
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {isDeleting ? (
                  <span>Deleting...</span>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Record</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RESOLVE INFRACTION */}
      {resolvingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <form onSubmit={handleResolveSubmit} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-600">
                <CheckCircle2 className="w-5 h-5" />
                <h3 className="text-base font-black text-slate-900">Resolve Violation</h3>
              </div>
              <button
                type="button"
                onClick={() => setResolvingTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-extrabold text-slate-900">{resolvingTarget.title}</p>
              <p className="text-slate-500">{resolvingTarget.locationName} • {resolvingTarget.truckName || 'Site violation'}</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Remediation & Corrective Actions Taken <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="input-remediation-notes"
                required
                rows={3}
                value={remediationText}
                onChange={(e) => setRemediationText(e.target.value)}
                placeholder="Describe corrective actions (e.g. fryer mat replaced, noise reduced to 58 dBA, GFCI cord re-routed)..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResolvingTarget(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUpdating}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black px-5 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {isUpdating ? 'Saving...' : 'Mark as Remediated'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RECORD NEW INFRACTION */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <form onSubmit={handleCreateSubmit} className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2 text-rose-600">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-lg font-black text-slate-900">Record Site Infraction</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{createError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Location <span className="text-rose-500">*</span>
                </label>
                <select
                  id="create-infraction-location"
                  value={newLocationId}
                  onChange={(e) => setNewLocationId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
                >
                  {locations.map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Food Truck (Optional)
                </label>
                <select
                  id="create-infraction-truck"
                  value={newTruckId}
                  onChange={(e) => setNewTruckId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
                >
                  <option value="">-- No specific truck --</option>
                  {trucks.map(trk => (
                    <option key={trk.id} value={trk.id}>{trk.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  id="create-infraction-category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
                >
                  <option value="noise_violation">Noise / Sound Ceiling Exceeded</option>
                  <option value="grease_spill">Grease / Oil Containment Breach</option>
                  <option value="unauthorized_generator">Unauthorized Combustion Generator</option>
                  <option value="fire_lane_obstruction">Fire Lane / Pedestrian Obstruction</option>
                  <option value="health_violation">Health & Handwash Temp Defect</option>
                  <option value="late_departure">Curfew / Late Departure</option>
                  <option value="other">Other Violation</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Severity Tier <span className="text-rose-500">*</span>
                </label>
                <select
                  id="create-infraction-severity"
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
                >
                  <option value="low_warning">Low - Verbal Warning</option>
                  <option value="medium_notice">Medium - Formal Notice</option>
                  <option value="high_suspension">High - Spot Suspension</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Infraction Title <span className="text-rose-500">*</span>
              </label>
              <input
                id="create-infraction-title"
                type="text"
                required
                placeholder="e.g. Generator noise level at 71 dBA (max 60 dBA allowed)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Detailed Incident Notes & Observations <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="create-infraction-desc"
                required
                rows={3}
                placeholder="Document decibel readings, spill area, timestamp, and operator statements..."
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Reporting Inspector / Officer
              </label>
              <input
                id="create-infraction-officer"
                type="text"
                value={newReportedBy}
                onChange={(e) => setNewReportedBy(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                id="btn-submit-new-infraction"
                type="submit"
                className="inline-flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black px-6 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Issue & Save Infraction</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
