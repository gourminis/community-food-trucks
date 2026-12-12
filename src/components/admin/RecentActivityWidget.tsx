import React, { useState, useEffect } from 'react';
import { 
  Activity, UserPlus, UtensilsCrossed, FileCode, Truck, 
  MapPin, Server, Search, ArrowUpRight, Clock, 
  Plus, CheckCircle2, RefreshCw, X, Trash2, 
  CheckSquare, Square, AlertTriangle, Calendar
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { 
  siteActivityService, 
  SiteActivityEvent, 
  ActivityEventType 
} from '../../services/siteActivityService';

export interface RecentActivityWidgetProps {
  onNavigateTab?: (tabId: string) => void;
}

export const RecentActivityWidget: React.FC<RecentActivityWidgetProps> = ({
  onNavigateTab
}) => {
  const { currentUser } = useAuth();
  const [activities, setActivities] = useState<SiteActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [uiAlert, setUiAlert] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  
  // Filtering states
  const [filterType, setFilterType] = useState<string>('ALL');
  const [dateRange, setDateRange] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Selection & Bulk Actions state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);

  // Quick Log Note Modal state
  const [isLogNoteModalOpen, setIsLogNoteModalOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDesc, setNoteDesc] = useState('');
  const [noteType, setNoteType] = useState<ActivityEventType>('system');
  const [submittingNote, setSubmittingNote] = useState(false);

  const showAlert = (type: 'error' | 'success', message: string) => {
    setUiAlert({ type, message });
    setTimeout(() => {
      setUiAlert((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  useEffect(() => {
    setLoading(true);

    // Purge any legacy test seed logs from Firestore
    siteActivityService.purgeLegacyTestLogs().catch((err) => {
      console.warn('Error purging legacy test logs:', err);
    });

    const unsubscribe = siteActivityService.subscribeRecentActivity(
      100,
      (events) => {
        setActivities(events);
        setLoading(false);
      },
      (errMsg) => {
        showAlert('error', errMsg);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const formatRelativeTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      if (isNaN(date.getTime())) return 'Recent';
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      if (diffMs < 0) return 'Just now';
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      return `${diffDays}d ago`;
    } catch {
      return 'Recent';
    }
  };

  const getEventBadge = (type: ActivityEventType) => {
    switch (type) {
      case 'user_registration':
        return {
          icon: <UserPlus className="w-3.5 h-3.5 text-indigo-400" />,
          color: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
          label: 'User & Auth'
        };
      case 'catering_inquiry':
        return {
          icon: <UtensilsCrossed className="w-3.5 h-3.5 text-rose-400" />,
          color: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
          label: 'Catering RFP'
        };
      case 'template_change':
        return {
          icon: <FileCode className="w-3.5 h-3.5 text-amber-400" />,
          color: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
          label: 'CRM & Template'
        };
      case 'truck_added':
        return {
          icon: <Truck className="w-3.5 h-3.5 text-emerald-400" />,
          color: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
          label: 'Fleet Event'
        };
      case 'location_added':
        return {
          icon: <MapPin className="w-3.5 h-3.5 text-teal-400" />,
          color: 'bg-teal-500/10 text-teal-300 border-teal-500/30',
          label: 'City Hub'
        };
      case 'gateway_config':
        return {
          icon: <Server className="w-3.5 h-3.5 text-sky-400" />,
          color: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
          label: 'Gateway Sync'
        };
      default:
        return {
          icon: <Activity className="w-3.5 h-3.5 text-purple-400" />,
          color: 'bg-purple-500/10 text-purple-300 border-purple-500/30',
          label: 'System'
        };
    }
  };

  // Filter activities based on Category, Date Range, and Search Query
  const filteredActivities = activities.filter((act) => {
    const matchesCategory = 
      filterType === 'ALL' ||
      (filterType === 'USERS' && act.type === 'user_registration') ||
      (filterType === 'CATERING' && act.type === 'catering_inquiry') ||
      (filterType === 'TEMPLATES' && act.type === 'template_change') ||
      (filterType === 'FLEET' && (act.type === 'truck_added' || act.type === 'location_added')) ||
      (filterType === 'SYSTEM' && (act.type === 'gateway_config' || act.type === 'system'));

    let matchesDate = true;
    if (dateRange !== 'ALL') {
      try {
        const eventTime = new Date(act.timestamp).getTime();
        const now = Date.now();
        if (dateRange === '24H') matchesDate = now - eventTime <= 1000 * 60 * 60 * 24;
        else if (dateRange === '7D') matchesDate = now - eventTime <= 1000 * 60 * 60 * 24 * 7;
        else if (dateRange === '30D') matchesDate = now - eventTime <= 1000 * 60 * 60 * 24 * 30;
      } catch {
        matchesDate = true;
      }
    }

    if (!searchQuery.trim()) return matchesCategory && matchesDate;
    const q = searchQuery.toLowerCase();
    return matchesCategory && matchesDate && (
      act.title.toLowerCase().includes(q) ||
      act.description.toLowerCase().includes(q) ||
      (act.actorEmail && act.actorEmail.toLowerCase().includes(q))
    );
  });

  // Toggle selection for bulk actions
  const toggleSelectAll = () => {
    if (selectedIds.length === filteredActivities.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredActivities.map((a) => a.id));
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => 
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Single Delete Handler
  const handleDeleteSingle = async (id: string) => {
    setDeletingId(id);
    try {
      await siteActivityService.deleteActivityEvent(id);
      setActivities((prev) => prev.filter((a) => a.id !== id));
      setSelectedIds((prev) => prev.filter((i) => i !== id));
      showAlert('success', 'Activity entry removed from stream.');
    } catch (err: any) {
      showAlert('error', 'Failed to delete activity entry: ' + (err?.message || 'Database error'));
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  // Bulk Delete Handler
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;

    setIsBulkDeleting(true);
    try {
      const count = selectedIds.length;
      await siteActivityService.deleteMultipleActivityEvents(selectedIds);
      setActivities((prev) => prev.filter((a) => !selectedIds.includes(a.id)));
      setSelectedIds([]);
      setShowBulkConfirmModal(false);
      showAlert('success', `Removed ${count} activity entries from stream.`);
    } catch (err: any) {
      showAlert('error', 'Failed to bulk delete activity entries: ' + (err?.message || 'Database error'));
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleAddLogNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;

    setSubmittingNote(true);
    try {
      const targetModuleMap: Record<ActivityEventType, string> = {
        system: 'system',
        user_registration: 'users',
        catering_inquiry: 'catering',
        template_change: 'crm-marketing',
        truck_added: 'trucks',
        location_added: 'locations',
        gateway_config: 'messaging-gateway'
      };

      await siteActivityService.logActivityEvent({
        type: noteType,
        title: noteTitle.trim(),
        description: noteDesc.trim() || 'Manual admin log note recorded.',
        actorEmail: currentUser?.email || 'Gourminis@gmail.com',
        actorUid: currentUser?.uid,
        targetModule: targetModuleMap[noteType] || 'system'
      });

      setNoteTitle('');
      setNoteDesc('');
      setIsLogNoteModalOpen(false);
      showAlert('success', 'Admin activity log note recorded.');
    } catch (err: any) {
      showAlert('error', 'Failed to save activity log note: ' + (err?.message || 'Database error'));
    } finally {
      setSubmittingNote(false);
    }
  };

  const hasActiveFilters = filterType !== 'ALL' || dateRange !== 'ALL' || searchQuery.trim() !== '';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl text-slate-100">
      {/* Widget Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
            <Activity className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-base font-extrabold text-white tracking-tight">Recent Activity Stream</h3>
              <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-mono font-bold flex items-center space-x-1">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                <span>Live Firestore Stream ({activities.length})</span>
              </span>
            </div>
            <p className="text-xs text-slate-400">Real-time chronological feed of live platform events, registrations, fleet updates &amp; inquiries</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBulkConfirmModal(true)}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5 shadow-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({selectedIds.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsLogNoteModalOpen(true)}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5 shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add Admin Log Note</span>
          </button>
        </div>
      </div>

      {/* UI Alert Banner */}
      {uiAlert && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            uiAlert.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center space-x-2">
            {uiAlert.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{uiAlert.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setUiAlert(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter Chips & Search Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* Category Filter Pills */}
          <div className="flex items-center space-x-1 overflow-x-auto text-[11px] font-bold pb-1 md:pb-0">
            {[
              { key: 'ALL', label: 'All Events' },
              { key: 'USERS', label: 'Users & Auth' },
              { key: 'CATERING', label: 'Catering RFPs' },
              { key: 'TEMPLATES', label: 'CRM & Templates' },
              { key: 'FLEET', label: 'Fleet & Hubs' },
              { key: 'SYSTEM', label: 'System Notes' }
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilterType(item.key)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0 ${
                  filterType === item.key ? 'bg-amber-500 text-slate-950 font-extrabold' : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Date Range Selector & Search Input */}
          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
              <Calendar className="w-3.5 h-3.5 text-slate-400 ml-1" />
              {[
                { key: 'ALL', label: 'All' },
                { key: '24H', label: '24h' },
                { key: '7D', label: '7d' },
                { key: '30D', label: '30d' }
              ].map((range) => (
                <button
                  key={range.key}
                  type="button"
                  onClick={() => setDateRange(range.key)}
                  className={`px-2 py-0.5 rounded-lg transition cursor-pointer ${
                    dateRange === range.key ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {range.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 md:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search activity logs..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500 font-medium"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setFilterType('ALL');
                  setDateRange('ALL');
                  setSearchQuery('');
                }}
                className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-[11px] transition cursor-pointer"
                title="Reset All Filters"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Selection Bar Header */}
        {filteredActivities.length > 0 && (
          <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-slate-800/60 px-1">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="flex items-center space-x-1.5 hover:text-white transition cursor-pointer font-semibold"
            >
              {selectedIds.length === filteredActivities.length && filteredActivities.length > 0 ? (
                <CheckSquare className="w-4 h-4 text-amber-400" />
              ) : (
                <Square className="w-4 h-4 text-slate-500" />
              )}
              <span>Select All Visible ({filteredActivities.length})</span>
            </button>

            {selectedIds.length > 0 && (
              <span className="text-amber-400 font-bold font-mono">
                {selectedIds.length} item{selectedIds.length > 1 ? 's' : ''} selected
              </span>
            )}
          </div>
        )}
      </div>

      {/* Timeline Stream */}
      {loading ? (
        <div className="p-8 text-center text-slate-500 space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-400" />
          <p className="text-xs">Connecting to live Firestore activity stream...</p>
        </div>
      ) : filteredActivities.length === 0 ? (
        <div className="p-8 text-center text-slate-500 space-y-1 bg-slate-950 rounded-xl border border-slate-800">
          <p className="text-xs font-bold text-slate-300">No matching activity logs found</p>
          <p className="text-[11px] text-slate-500">
            {hasActiveFilters
              ? 'Try adjusting your category filter, date range, or search query.'
              : 'Live platform events will appear here automatically as users, trucks, hubs, and inquiries interact with the platform.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
          {filteredActivities.map((act) => {
            const badge = getEventBadge(act.type);
            const isSelected = selectedIds.includes(act.id);
            const isDeletingThis = deletingId === act.id;
            const isConfirmingThis = confirmDeleteId === act.id;

            return (
              <div
                key={act.id}
                className={`p-3 rounded-xl transition flex items-start justify-between gap-3 group border ${
                  isSelected
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-slate-950/80 hover:bg-slate-950 border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start space-x-3 min-w-0 flex-1">
                  {/* Select Checkbox */}
                  <button
                    type="button"
                    onClick={() => toggleSelectId(act.id)}
                    className="mt-1 text-slate-500 hover:text-amber-400 transition cursor-pointer shrink-0"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-600" />
                    )}
                  </button>

                  <div className={`p-2 rounded-xl border ${badge.color} shrink-0 mt-0.5`}>
                    {badge.icon}
                  </div>

                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase border ${badge.color}`}>
                        {badge.label}
                      </span>
                      <h4 className="text-xs font-bold text-slate-100 group-hover:text-amber-400 transition truncate">
                        {act.title}
                      </h4>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {act.description}
                    </p>

                    {act.actorEmail && (
                      <span className="text-[10px] text-slate-500 font-mono block">
                        Actor: <strong className="text-slate-400">{act.actorEmail}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Action Bar (Time + Jump + Delete) */}
                <div className="flex flex-col items-end space-y-1.5 shrink-0">
                  <span className="text-[10px] font-mono text-slate-400 flex items-center space-x-1">
                    <Clock className="w-3 h-3 text-slate-500" />
                    <span>{formatRelativeTime(act.timestamp)}</span>
                  </span>

                  <div className="flex items-center space-x-1">
                    {act.targetModule && onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab(act.targetModule!)}
                        className="px-2 py-0.5 bg-slate-900 hover:bg-amber-500 text-slate-400 hover:text-slate-950 border border-slate-800 hover:border-amber-400 rounded text-[10px] font-semibold transition cursor-pointer flex items-center space-x-1"
                        title="Jump to module"
                      >
                        <span>Jump</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}

                    {/* Single Delete Button with 2-step confirm */}
                    {isConfirmingThis ? (
                      <div className="flex items-center space-x-1 animate-in fade-in duration-100">
                        <button
                          type="button"
                          onClick={() => handleDeleteSingle(act.id)}
                          disabled={isDeletingThis}
                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-[10px] font-bold transition flex items-center space-x-1 cursor-pointer"
                        >
                          {isDeletingThis ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <span>Confirm</span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-0.5 bg-slate-800 text-slate-400 hover:text-white rounded text-[10px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(act.id)}
                        className="p-1 text-slate-600 hover:text-rose-400 hover:bg-slate-900 rounded transition cursor-pointer opacity-80 group-hover:opacity-100"
                        title="Delete log entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bulk Delete Modal Confirmation */}
      {showBulkConfirmModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl animate-in fade-in duration-150">
            <div className="w-10 h-10 bg-rose-500/20 border border-rose-500/30 rounded-xl flex items-center justify-center text-rose-400 mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-sm font-bold text-white">Delete Selected Activity Logs</h3>
              <p className="text-xs text-slate-400">
                Are you sure you want to permanently remove <strong className="text-white">{selectedIds.length}</strong> activity log entries from the stream?
              </p>
            </div>

            <div className="flex items-center justify-center space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBulkConfirmModal(false)}
                className="px-3 py-2 bg-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={isBulkDeleting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition flex items-center space-x-1.5 cursor-pointer"
              >
                {isBulkDeleting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Yes, Delete {selectedIds.length} Logs</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Admin Log Note Modal */}
      {isLogNoteModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Plus className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Record Admin Log Note</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLogNoteModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddLogNote} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Event Category</label>
                <select
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as ActivityEventType)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 font-medium"
                >
                  <option value="system">System / Operations Note</option>
                  <option value="user_registration">User &amp; Account Event</option>
                  <option value="catering_inquiry">Catering &amp; RFP Dispatch</option>
                  <option value="template_change">Template &amp; CRM Change</option>
                  <option value="truck_added">Food Truck Fleet Change</option>
                  <option value="location_added">City Hub / Venue Change</option>
                  <option value="gateway_config">Messaging Gateway Change</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Event Title</label>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g., Manual vendor payout processed..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Description / Details</label>
                <textarea
                  rows={3}
                  value={noteDesc}
                  onChange={(e) => setNoteDesc(e.target.value)}
                  placeholder="Provide context or notes..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 font-medium leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLogNoteModalOpen(false)}
                  className="px-3 py-2 bg-slate-800 text-slate-300 hover:text-white rounded-xl font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingNote}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl transition flex items-center space-x-1 cursor-pointer"
                >
                  {submittingNote && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Log Entry</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
