import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Truck, MenuItem, Schedule, Location } from '../types';
import { truckService } from '../services/truckService';
import { menuItemService } from '../services/menuItemService';
import { scheduleService } from '../services/scheduleService';
import { locationService } from '../services/locationService';
import { bookableSpotService } from '../services/bookableSpotService';
import { useAuth } from '../firebase';
import { where, orderBy, QueryConstraint } from 'firebase/firestore';
import { useFirestoreCollection, useTruckBookings, reconcile, ReconcileResult } from '../hooks/useFirestore';
import { 
  ArrowLeft, Save, Truck as TruckIcon, Image as ImageIcon, Map as MapIcon, 
  AlertTriangle, Plus, Trash2, Edit2, CheckCircle, XCircle, Calendar, Clock, 
  MapPin, Crop, Share2, Bell, Mail, Users, ShieldCheck, BarChart2, RefreshCw, 
  Filter, Zap, Activity, RotateCcw, Database, Laptop, Sliders, AlertCircle, 
  ChevronDown, ChevronUp, ChevronRight, LayoutList, Info, Phone, User as UserIcon, QrCode,
  Navigation, Utensils, Layers, Menu as MenuIcon, X as XIcon, Pin, Palette, Sparkles
} from 'lucide-react';
import { cateringService } from '../services/cateringService';
import { TruckQrCodeStudioModal } from '../components/trucks/TruckQrCodeStudioModal';
import { EmbeddedQrCodeStudio } from '../components/trucks/EmbeddedQrCodeStudio';
import { BookingDetailsModal } from '../components/owner/BookingDetailsModal';
import { TruckScheduleCalendarView } from '../components/owner/TruckScheduleCalendarView';
import { ImageUpload } from '../components/ImageUpload';
import { QrCodeManagementConsole } from '../components/admin/QrCodeManagementConsole';
import { SocialPublisher } from '../components/owner/SocialPublisher';
import { SubscribersDashboardTab } from '../components/owner/SubscribersDashboardTab';
import { OwnerComplianceVault } from '../components/owner/OwnerComplianceVault';
import { OwnerCateringBiddingTab } from '../components/owner/OwnerCateringBiddingTab';
import { OwnerMessagingHubTab } from '../components/owner/OwnerMessagingHubTab';
import { AnalyticsDashboardTab } from '../components/owner/AnalyticsDashboardTab';
import { OwnerReviewSyncTab } from '../components/owner/OwnerReviewSyncTab';
import { SyncDiagnosticPanel } from '../components/owner/SyncDiagnosticPanel';
import { subscriptionService } from '../services/subscriptionService';
import { emailNotificationService } from '../services/emailNotificationService';
import { UtensilsCrossed, MessageSquare, Star, Package, FileText, Tag } from 'lucide-react';
import { SavedPackagesCRUDManager } from '../components/catering/SavedPackagesCRUDManager';
import { InvoiceVisualCustomizerModal } from '../components/catering/InvoiceVisualCustomizerModal';
import { dashboardLayoutService } from '../services/dashboardLayoutService';
import { siteCopyService, SiteCopyBlock, DEFAULT_SITE_COPY_BLOCKS, NavCategoryConfig, DEFAULT_NAV_CATEGORIES } from '../services/siteCopyService';
import { TruckNavLinksCmsModal } from '../components/admin/TruckNavLinksCmsModal';
import { getCategoryIconComponent } from '../components/admin/EditNavStructureModal';
import { detectScheduleConflicts, checkCandidateConflict, ScheduleConflict } from '../utils/scheduleConflictChecker';
import { ScheduleConflictAlert } from '../components/owner/ScheduleConflictAlert';
import { useDebouncedCallback } from '../hooks/useDebounce';
import { SleekDatePicker, SleekTimePicker } from '../components/common/SleekDatePicker';

// -------------------------------------------------------------
// FIRESTORE METADATA & RECONCILIATION DIAGNOSTIC PANEL COMPONENT
// -------------------------------------------------------------

export interface DiagnosticPanelProps {
  serverSnapshotTimestamp: number | null;
  localStateTimestamp: number;
  lastMutationAction?: string;
  remoteBookings: Schedule[];
  localSchedules: Schedule[];
  bookingsLoading: boolean;
  bookingsError: Error | null;
  bookingsIsFallback: boolean;
  reconciliation: ReconcileResult<Schedule>;
  syncStatus: 'in_sync' | 'mismatch' | 'reconciling';
  syncDiagnosticInfo: string | null;
  onForceReconcile: () => Promise<void> | void;
  onSimulateOutOfSync?: () => void;
}

export function DiagnosticPanel({
  serverSnapshotTimestamp,
  localStateTimestamp,
  lastMutationAction = 'none',
  remoteBookings,
  localSchedules,
  bookingsLoading,
  bookingsError,
  bookingsIsFallback,
  reconciliation,
  syncStatus,
  syncDiagnosticInfo,
  onForceReconcile,
  onSimulateOutOfSync
}: DiagnosticPanelProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [now, setNow] = useState<number>(Date.now());
  const [isReconciling, setIsReconciling] = useState<boolean>(false);

  // Live relative-time ticker
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTs = (ts: number | string | null | undefined) => {
    if (!ts) return { clock: 'Not recorded', relative: '—', raw: '0', iso: 'N/A' };
    const num = typeof ts === 'string' ? Date.parse(ts) : ts;
    if (isNaN(num) || num <= 0) return { clock: 'Invalid', relative: '—', raw: '0', iso: 'N/A' };

    const date = new Date(num);
    const clock = date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3
    });
    const diffSec = Math.floor((now - num) / 1000);
    let relative = '';
    if (diffSec < 2) relative = 'just now';
    else if (diffSec < 60) relative = `${diffSec}s ago`;
    else if (diffSec < 3600) relative = `${Math.floor(diffSec / 60)}m ago`;
    else relative = `${Math.floor(diffSec / 3600)}h ago`;

    return { clock, relative, raw: String(num), iso: date.toISOString() };
  };

  const serverTs = formatTs(serverSnapshotTimestamp);
  const localTs = formatTs(localStateTimestamp);
  const { isStale, timeDifferenceMs, reason, staleDocIds, missingInLocal, missingOnServer, fieldMismatches } = reconciliation;

  const handleReconcile = async () => {
    setIsReconciling(true);
    try {
      await onForceReconcile();
    } finally {
      setIsReconciling(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden transition-all duration-200">
      {/* HEADER WITH STATUS BADGE & FORCE RECONCILE BUTTON */}
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        className="px-4 py-3 bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200 cursor-pointer flex items-center justify-between gap-3 hover:bg-slate-100/80 transition-colors select-none flex-wrap sm:flex-nowrap"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className={`p-1.5 rounded-lg ${isStale ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Firestore Metadata & Reconciliation Diagnostic Panel
              </span>
              {isStale ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                  <AlertTriangle className="h-3 w-3 text-amber-600" />
                  <span>Out-of-Sync Detected (isStale = true)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <CheckCircle className="h-3 w-3 text-emerald-600" />
                  <span>Synchronized (isStale = false)</span>
                </span>
              )}
              {syncStatus === 'reconciling' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-100 text-blue-800 border border-blue-200">
                  <RefreshCw className="h-3 w-3 text-blue-600 animate-spin" />
                  <span>Reconciling...</span>
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5 flex-wrap">
              <span>
                Server Snapshot: <strong className="font-mono text-slate-700">{serverTs.clock}</strong> ({serverTs.relative})
              </span>
              <span>•</span>
              <span>
                Local State: <strong className="font-mono text-slate-700">{localTs.clock}</strong> ({localTs.relative})
              </span>
              <span>•</span>
              <span>
                Delta: <strong className={`font-mono ${timeDifferenceMs > 250 ? 'text-amber-700' : 'text-slate-700'}`}>
                  {timeDifferenceMs > 0 ? `+${timeDifferenceMs}ms` : `${timeDifferenceMs}ms`}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {/* FORCE RECONCILE BUTTON */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleReconcile();
            }}
            disabled={isReconciling}
            title="Reset local state cache, clear drift, and re-fetch latest server documents from Firestore"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-md shadow-2xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${isReconciling ? 'animate-spin' : ''}`} />
            <span>Force Reconcile</span>
          </button>

          <button 
            type="button"
            className="text-slate-400 hover:text-slate-600 p-1"
            aria-label="Toggle panel visibility"
          >
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* DETAILED DIAGNOSTIC BODY */}
      {isExpanded && (
        <div className="p-4 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* FIRESTORE SERVER SNAPSHOT METADATA */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Database className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Firestore Server Snapshot</span>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    bookingsIsFallback ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'
                  }`}>
                    {bookingsIsFallback ? 'Fallback Cache' : 'Live Snapshot'}
                  </span>
                </div>

                <div className="space-y-1.5 font-mono text-[11px] text-slate-600">
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Snapshot Timestamp:</span>
                    <span className="font-semibold text-slate-900">{serverTs.clock}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Relative Age:</span>
                    <span className="text-slate-700">{serverTs.relative}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Raw Epoch (ms):</span>
                    <span className="text-slate-600 truncate max-w-[130px]" title={serverTs.raw}>{serverTs.raw}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Server Bookings:</span>
                    <span className="font-bold text-slate-800">{remoteBookings.length} docs</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5">
                    <span className="text-slate-500 font-sans">Stream State:</span>
                    <span className="text-indigo-700 font-medium">
                      {bookingsLoading ? 'Streaming updates...' : 'Subscribed'}
                    </span>
                  </div>
                </div>
              </div>

              {bookingsError && (
                <div className="mt-2 p-1.5 bg-rose-50 border border-rose-200 rounded text-[10px] text-rose-700">
                  {bookingsError.message}
                </div>
              )}
            </div>

            {/* LOCAL REACT STATE METADATA */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Laptop className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Local React State</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                    In-Memory Cache
                  </span>
                </div>

                <div className="space-y-1.5 font-mono text-[11px] text-slate-600">
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Local State Timestamp:</span>
                    <span className="font-semibold text-slate-900">{localTs.clock}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Relative Age:</span>
                    <span className="text-slate-700">{localTs.relative}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Raw Epoch (ms):</span>
                    <span className="text-slate-600 truncate max-w-[130px]" title={localTs.raw}>{localTs.raw}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Local Stops:</span>
                    <span className="font-bold text-slate-800">{localSchedules.length} stops</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5">
                    <span className="text-slate-500 font-sans">Last Mutation Action:</span>
                    <span className="text-emerald-700 font-medium font-mono">{lastMutationAction}</span>
                  </div>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
                <span>Hook: <code className="text-indigo-600 font-semibold">useTruckBookings (Compound Index)</code></span>
                <span>Scope: Filtered Reads</span>
              </div>
            </div>

            {/* RECONCILIATION VERDICT & STATUS */}
            <div className={`p-3 border rounded-lg flex flex-col justify-between ${
              isStale ? 'bg-amber-50/70 border-amber-200' : 'bg-emerald-50/70 border-emerald-200'
            }`}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Zap className={`h-3.5 w-3.5 ${isStale ? 'text-amber-600' : 'text-emerald-600'}`} />
                    <span>Reconciliation Engine</span>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    isStale ? 'bg-amber-200 text-amber-900' : 'bg-emerald-200 text-emerald-900'
                  }`}>
                    {isStale ? 'STALE' : 'VERIFIED'}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60 font-mono">
                    <span className="text-slate-500 font-sans">isStale Flag:</span>
                    <span className={`font-bold ${isStale ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {String(isStale)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60 font-mono">
                    <span className="text-slate-500 font-sans">Server Delta:</span>
                    <span className="font-semibold text-slate-800">
                      {timeDifferenceMs > 0 ? `+${timeDifferenceMs}ms` : `${timeDifferenceMs}ms`}
                    </span>
                  </div>
                  <div className="py-0.5">
                    <span className="text-slate-500 block mb-0.5">Diagnostic Reason:</span>
                    <p className={`text-[11px] font-medium leading-snug ${isStale ? 'text-amber-900' : 'text-emerald-900'}`}>
                      {reason}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[10px]">
                <span className="text-slate-500">Pipeline State:</span>
                <span className={`font-semibold ${syncStatus === 'in_sync' ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {syncStatus.toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          {/* DISCREPANCIES (IF ANY) */}
          {(staleDocIds.length > 0 || missingInLocal.length > 0 || missingOnServer.length > 0 || fieldMismatches.length > 0) && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                <span>Detected Discrepancies:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                {staleDocIds.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Stale Docs ({staleDocIds.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate" title={staleDocIds.join(', ')}>
                      {staleDocIds.join(', ')}
                    </div>
                  </div>
                )}
                {missingInLocal.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Missing in Local ({missingInLocal.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate" title={missingInLocal.join(', ')}>
                      {missingInLocal.join(', ')}
                    </div>
                  </div>
                )}
                {missingOnServer.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Missing on Server ({missingOnServer.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate" title={missingOnServer.join(', ')}>
                      {missingOnServer.join(', ')}
                    </div>
                  </div>
                )}
                {fieldMismatches.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Field Mismatches ({fieldMismatches.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate">
                      {fieldMismatches.map(f => `${f.field}`).join(', ')}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CONTROLS FOOTER */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-slate-500">
            <div className="flex items-center gap-1.5 text-[11px]">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>
                Drift Tolerance: <strong className="text-slate-700">250ms</strong>
                {' • '}
                Diagnostic Message: <span className="font-mono text-slate-600">{syncDiagnosticInfo || 'Nominal'}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {onSimulateOutOfSync && (
                <button
                  type="button"
                  onClick={onSimulateOutOfSync}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded shadow-2xs transition-colors cursor-pointer"
                  title="Simulate an artificial state mismatch to verify that the panel detects out-of-sync bookings"
                >
                  <Sliders className="h-3 w-3 text-amber-600" />
                  <span>Test Out-of-Sync Detector</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReconcile}
                disabled={isReconciling}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                title="Resets the local state cache and re-queries Firestore"
              >
                <RotateCcw className={`h-3 w-3 ${isReconciling ? 'animate-spin' : ''}`} />
                <span>Force Reconcile (Reset Cache)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TruckDashboard() {
  const { truckId } = useParams<{ truckId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser, isSuperAdmin } = useAuth();
  
  const [truck, setTruck] = useState<Truck | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [targetSocialScheduleId, setTargetSocialScheduleId] = useState<string | undefined>(undefined);
  const [subscribersCount, setSubscribersCount] = useState<number>(0);
  const [allOwnerTrucks, setAllOwnerTrucks] = useState<Truck[]>([]);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);
  const [navCopyBlocks, setNavCopyBlocks] = useState<Record<string, SiteCopyBlock>>(DEFAULT_SITE_COPY_BLOCKS);
  const [navCategories, setNavCategories] = useState<NavCategoryConfig[]>(DEFAULT_NAV_CATEGORIES);
  const navUserId = currentUser?.uid || 'default_admin';
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [isCmsNavModalOpen, setIsCmsNavModalOpen] = useState<boolean>(false);

  useEffect(() => {
    dashboardLayoutService.getUserNavExpandedGroups(navUserId).then((saved) => {
      if (saved && typeof saved === 'object') {
        setExpandedGroups(saved);
      }
    });
  }, [navUserId]);

  const [pinnedToolIds, setPinnedToolIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(`pinned_truck_tools_${navUserId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn('Failed to parse pinned_truck_tools from localStorage:', e);
    }
    return ['profile', 'schedule', 'menu'];
  });

  const togglePinTool = (toolId: string) => {
    setPinnedToolIds((prev) => {
      const isPinned = prev.includes(toolId);
      const updated = isPinned ? prev.filter((id) => id !== toolId) : [...prev, toolId];
      try {
        localStorage.setItem(`pinned_truck_tools_${navUserId}`, JSON.stringify(updated));
      } catch (e) {
        console.warn('Failed to save pinned tools to localStorage:', e);
      }
      return updated;
    });
  };

  useEffect(() => {
    const unsubBlocks = siteCopyService.subscribeToAllCopyBlocks((allBlocks) => {
      setNavCopyBlocks(allBlocks);
    });
    const unsubCats = siteCopyService.subscribeToNavCategories((cats) => {
      setNavCategories(cats);
    });
    return () => {
      unsubBlocks();
      unsubCats();
    };
  }, []);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups((prev) => {
      const isCurrentlyExpanded = prev[groupName] !== false;
      const updated = {
        ...prev,
        [groupName]: !isCurrentlyExpanded,
      };
      dashboardLayoutService.saveUserNavExpandedGroups(navUserId, updated);
      return updated;
    });
  };

  const [customLinkOrder, setCustomLinkOrder] = useState<string[]>([]);

  useEffect(() => {
    dashboardLayoutService.getUserCustomSubLinkOrder(navUserId).then((savedOrder) => {
      if (savedOrder && Array.isArray(savedOrder) && savedOrder.length > 0) {
        setCustomLinkOrder(savedOrder);
      }
    });
  }, [navUserId]);

  const moveSubLink = (toolId: string, direction: 'up' | 'down', groupItems: Array<{ id: string }>) => {
    const itemIdsInGroup = groupItems.map(i => i.id);
    const currentIndex = itemIdsInGroup.indexOf(toolId);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= itemIdsInGroup.length) return;

    const reorderedGroup = [...itemIdsInGroup];
    const [movedId] = reorderedGroup.splice(currentIndex, 1);
    reorderedGroup.splice(targetIndex, 0, movedId);

    const allBaseIds = ['profile', 'special-offers', 'menu', 'menu-packages', 'schedule', 'qr-sign', 'media', 'label-studio', 'social', 'subscribers', 'reviews', 'messaging', 'analytics', 'catering', 'invoice-branding', 'compliance'];
    const currentFullOrder = customLinkOrder.length > 0 ? [...customLinkOrder] : [...allBaseIds];

    const groupSet = new Set(itemIdsInGroup);
    let insertIndex = currentFullOrder.findIndex(id => groupSet.has(id));
    if (insertIndex === -1) insertIndex = 0;

    const remainingOrder = currentFullOrder.filter(id => !groupSet.has(id));
    remainingOrder.splice(insertIndex, 0, ...reorderedGroup);

    setCustomLinkOrder(remainingOrder);
    dashboardLayoutService.saveUserCustomSubLinkOrder(navUserId, remainingOrder);
  };

  const tabFromQuery = searchParams.get('tab');
  const validTabs = ['profile', 'special-offers', 'media', 'menu', 'schedule', 'catering', 'compliance', 'social', 'subscribers', 'messaging', 'analytics', 'reviews', 'menu-packages', 'invoice-branding', 'label-studio'];
  const [activeTab, setActiveTab] = useState<'profile' | 'special-offers' | 'media' | 'menu' | 'schedule' | 'catering' | 'compliance' | 'social' | 'subscribers' | 'messaging' | 'analytics' | 'reviews' | 'menu-packages' | 'invoice-branding' | 'label-studio'>(
    tabFromQuery && validTabs.includes(tabFromQuery)
      ? (tabFromQuery as any)
      : 'analytics'
  );

  useEffect(() => {
    if (tabFromQuery && validTabs.includes(tabFromQuery)) {
      setActiveTab(tabFromQuery as any);
    }
  }, [tabFromQuery]);

  useEffect(() => {
    if (truck) {
      const activeNavTitle = navCopyBlocks[`nav.${activeTab}.title`]?.content || activeTab;
      document.title = `${truck.name} - ${activeNavTitle} | Food Truck Platform`;
    }
  }, [truck, activeTab, navCopyBlocks]);

  const handleTabChange = (tab: 'profile' | 'special-offers' | 'media' | 'menu' | 'schedule' | 'catering' | 'compliance' | 'social' | 'subscribers' | 'messaging' | 'analytics' | 'reviews' | 'menu-packages' | 'invoice-branding' | 'label-studio') => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };


  // Form states
  const [formData, setFormData] = useState<Partial<Truck>>({});
  const [isInvoiceCustomizerModalOpen, setIsInvoiceCustomizerModalOpen] = useState(false);
  
  // Menu Item states
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [showMenuItemForm, setShowMenuItemForm] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [menuFormData, setMenuFormData] = useState<Partial<MenuItem>>({
    name: '',
    description: '',
    price: 0,
    category: 'Mains',
    isAvailable: true,
  });

  // Schedule states
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [notifySubscribersOnSchedule, setNotifySubscribersOnSchedule] = useState(true);
  const [scheduleNotificationNote, setScheduleNotificationNote] = useState('');
  const [scheduleFormData, setScheduleFormData] = useState<Partial<Schedule>>({
    locationId: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '11:00',
    endTime: '14:00'
  });
  const [showNewLocModal, setShowNewLocModal] = useState(false);
  const [newLocName, setNewLocName] = useState('');
  const [newLocAddress, setNewLocAddress] = useState('');
  const [creatingLocation, setCreatingLocation] = useState(false);

  // Interactive Booking Modal and Calendar/List View Mode states
  const [scheduleViewMode, setScheduleViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedBookingForModal, setSelectedBookingForModal] = useState<Schedule | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  // -------------------------------------------------------------
  // FIRESTORE 'bookings' COLLECTION SYNC & RECONCILIATION
  // Efficient compound-indexed filtering by 'truckId', 'date', and 'status'
  // -------------------------------------------------------------
  type BookingDateScope = 'recent_30' | 'today' | 'next_7' | 'next_30' | 'next_90' | 'this_month' | 'past_30' | 'custom' | 'all';
  type BookingStatusFilter = 'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled';
  const [dateScope, setDateScope] = useState<BookingDateScope>('recent_30');
  const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  // Determine active start and end dates for compound index filtering (significantly reduces Firestore read counts)
  const { activeStartDate, activeEndDate } = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    if (dateScope === 'all') {
      return { activeStartDate: null, activeEndDate: null };
    }
    if (dateScope === 'custom') {
      return {
        activeStartDate: customStartDate || null,
        activeEndDate: customEndDate || null
      };
    }
    if (dateScope === 'today') {
      return { activeStartDate: today, activeEndDate: today };
    }
    if (dateScope === 'next_7') {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      return { activeStartDate: today, activeEndDate: d.toISOString().split('T')[0] };
    }
    if (dateScope === 'next_30') {
      const d = new Date();
      d.setDate(d.getDate() + 30);
      return { activeStartDate: today, activeEndDate: d.toISOString().split('T')[0] };
    }
    if (dateScope === 'next_90') {
      const d = new Date();
      d.setDate(d.getDate() + 90);
      return { activeStartDate: today, activeEndDate: d.toISOString().split('T')[0] };
    }
    if (dateScope === 'this_month') {
      const now = new Date();
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const end = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { activeStartDate: start, activeEndDate: end };
    }
    if (dateScope === 'past_30') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      return { activeStartDate: d.toISOString().split('T')[0], activeEndDate: today };
    }
    // Default 'recent_30': rolling 30 days window from today
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return { activeStartDate: d.toISOString().split('T')[0], activeEndDate: null };
  }, [dateScope, customStartDate, customEndDate]);

  const activeMinBookingDate = activeStartDate;

  // Preset date switcher
  const handleDatePresetChange = (scope: BookingDateScope) => {
    const today = new Date().toISOString().split('T')[0];
    setDateScope(scope);
    if (scope === 'all') {
      setCustomStartDate('');
      setCustomEndDate('');
    } else if (scope === 'today') {
      setCustomStartDate(today);
      setCustomEndDate(today);
    } else if (scope === 'next_7') {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      setCustomStartDate(today);
      setCustomEndDate(d.toISOString().split('T')[0]);
    } else if (scope === 'next_30') {
      const d = new Date();
      d.setDate(d.getDate() + 30);
      setCustomStartDate(today);
      setCustomEndDate(d.toISOString().split('T')[0]);
    } else if (scope === 'next_90') {
      const d = new Date();
      d.setDate(d.getDate() + 90);
      setCustomStartDate(today);
      setCustomEndDate(d.toISOString().split('T')[0]);
    } else if (scope === 'this_month') {
      const now = new Date();
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const end = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      setCustomStartDate(start);
      setCustomEndDate(end);
    } else if (scope === 'past_30') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      setCustomStartDate(d.toISOString().split('T')[0]);
      setCustomEndDate(today);
    } else if (scope === 'recent_30') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      setCustomStartDate(d.toISOString().split('T')[0]);
      setCustomEndDate('');
    }
  };

  const handleCustomStartDateChange = (val: string) => {
    setCustomStartDate(val);
    setDateScope('custom');
  };

  const handleCustomEndDateChange = (val: string) => {
    setCustomEndDate(val);
    setDateScope('custom');
  };

  const handleResetAllFilters = () => {
    setDateScope('all');
    setStatusFilter('all');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  // Helper to determine the lifecycle status of a booking (Pending, Confirmed, Completed, Cancelled)
  const getEffectiveStatus = useCallback((booking: Schedule): 'pending' | 'confirmed' | 'completed' | 'cancelled' => {
    if (booking.status === 'cancelled' || booking.status === 'rejected') {
      return 'cancelled';
    }
    if (booking.status === 'completed') {
      return 'completed';
    }
    if (booking.status === 'pending' || booking.status === 'pending_approval') {
      return 'pending';
    }
    // Check if event date/time has already concluded
    const today = new Date().toISOString().split('T')[0];
    const currentTime = new Date().toTimeString().slice(0, 5);
    if (booking.date < today || (booking.date === today && booking.endTime && booking.endTime < currentTime)) {
      return 'completed';
    }
    return 'confirmed';
  }, []);

  // Compute status counts within the active date scope
  const statusCounts = useMemo(() => {
    const counts = { all: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
    schedules.forEach(item => {
      if (activeStartDate && item.date < activeStartDate) return;
      if (activeEndDate && item.date > activeEndDate) return;
      counts.all++;
      const eff = getEffectiveStatus(item);
      if (eff === 'pending') counts.pending++;
      else if (eff === 'confirmed') counts.confirmed++;
      else if (eff === 'completed') counts.completed++;
      else if (eff === 'cancelled') counts.cancelled++;
    });
    return counts;
  }, [schedules, activeStartDate, activeEndDate, getEffectiveStatus]);

  // Derived filtered bookings list for display in the dashboard
  const displayedSchedules = useMemo(() => {
    return schedules
      .filter(item => {
        // Status filter
        if (statusFilter !== 'all') {
          const eff = getEffectiveStatus(item);
          if (eff !== statusFilter) return false;
        }
        // Date range filter
        if (activeStartDate && item.date < activeStartDate) return false;
        if (activeEndDate && item.date > activeEndDate) return false;
        return true;
      })
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.startTime || '').localeCompare(b.startTime || ''));
  }, [schedules, statusFilter, activeStartDate, activeEndDate, getEffectiveStatus]);

  // -------------------------------------------------------------
  // AUTOMATED SCHEDULE CONFLICT CHECKER
  // Real-time detection of overlapping bookings on the same date
  // -------------------------------------------------------------
  const scheduleConflicts: ScheduleConflict[] = useMemo(() => {
    return detectScheduleConflicts(schedules, locations);
  }, [schedules, locations]);

  // Real-time conflict validation for candidate schedule when adding or editing a stop
  const candidateConflicts: ScheduleConflict[] = useMemo(() => {
    if (!showScheduleForm || !scheduleFormData.date || !scheduleFormData.startTime || !scheduleFormData.endTime) {
      return [];
    }
    return checkCandidateConflict(
      {
        id: editingSchedule?.id,
        date: scheduleFormData.date,
        startTime: scheduleFormData.startTime,
        endTime: scheduleFormData.endTime,
        locationId: scheduleFormData.locationId || ''
      },
      schedules,
      locations
    );
  }, [showScheduleForm, scheduleFormData.date, scheduleFormData.startTime, scheduleFormData.endTime, scheduleFormData.locationId, editingSchedule, schedules, locations]);

  // Real-time Firestore subscription to 'bookings' collection using compound index filtering (truckId + date range + status)
  // Drastically reduces read operations per dashboard load by querying with where('truckId', '==', truckId) + where('status', '==', status) + where('date', '>=', startDate) [&& where('date', '<=', endDate)]
  const { 
    data: remoteBookings, 
    loading: bookingsLoading, 
    error: bookingsError,
    lastUpdated: bookingsLastUpdated,
    isFallback: bookingsIsFallback
  } = useTruckBookings(truckId, {
    status: (statusFilter === 'pending' || statusFilter === 'cancelled') ? statusFilter : undefined,
    startDate: activeStartDate,
    endDate: activeEndDate,
    orderDirection: 'asc'
  });

  // Sync state & diagnostic tracking
  const [lastMutationTimestamp, setLastMutationTimestamp] = useState<number>(0);
  const [lastMutationAction, setLastMutationAction] = useState<string>('initial_load');
  const [syncStatus, setSyncStatus] = useState<'in_sync' | 'mismatch' | 'reconciling'>('in_sync');
  const [syncDiagnosticInfo, setSyncDiagnosticInfo] = useState<string | null>(null);
  const [showSyncDiagnostics, setShowSyncDiagnostics] = useState<boolean>(true);

  // Explicit wrapper around local bookings/schedules state updater to track all mutations
  const updateLocalBookingsState = useCallback((
    actionType: 'initial_load' | 'mutation_create' | 'mutation_update' | 'mutation_delete' | 'force_refresh' | 'reconcile_snapshot',
    newBookingsOrUpdater: Schedule[] | ((prev: Schedule[]) => Schedule[])
  ) => {
    setLastMutationAction(actionType);
    setSchedules((prev) => {
      const next = typeof newBookingsOrUpdater === 'function' ? newBookingsOrUpdater(prev) : newBookingsOrUpdater;
      console.log(`[TruckDashboard:LocalStateUpdater] '${actionType}' triggered:`, {
        actionType,
        truckId,
        previousCount: prev.length,
        nextCount: next.length,
        delta: next.length - prev.length,
        previousIds: prev.map(p => p.id),
        nextIds: next.map(n => n.id),
        timestamp: new Date().toISOString()
      });
      return next;
    });
  }, [truckId]);

  // 1. Detailed console logging within the 'useFirestore' hook call to track data arrival
  useEffect(() => {
    console.log(`[TruckDashboard:useFirestore] 'bookings' snapshot arrival:`, {
      truckId,
      remoteBookingsCount: remoteBookings.length,
      bookingsLoading,
      bookingsLastUpdated: bookingsLastUpdated ? new Date(bookingsLastUpdated).toISOString() : null,
      bookingsIsFallback,
      bookingsError: bookingsError ? (bookingsError.message || String(bookingsError)) : null,
      bookingIds: remoteBookings.map(b => b.id),
      bookingSnapshots: remoteBookings.map(b => ({
        id: b.id,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        locationId: b.locationId,
        spotNumber: (b as any).spotNumber,
        status: b.status,
        updatedAt: b.updatedAt
      })),
      timestamp: new Date().toISOString()
    });
  }, [remoteBookings, bookingsLoading, bookingsError, bookingsLastUpdated, bookingsIsFallback, truckId]);

  // 2. Real-time memoized reconciliation result comparing local state timestamps with latest server document updates
  const reconciliation = useMemo(() => {
    return reconcile<Schedule>(schedules, remoteBookings, {
      localTimestamp: lastMutationTimestamp,
      serverTimestamp: bookingsLastUpdated,
      toleranceMs: 250,
      timestampFields: ['updatedAt', 'createdAt'],
      comparedFields: ['status', 'date', 'startTime', 'endTime', 'locationId']
    });
  }, [schedules, remoteBookings, lastMutationTimestamp, bookingsLastUpdated]);

  // 3. Reconcile local state with latest Firestore updates when 'isStale' is detected
  useEffect(() => {
    if (bookingsLoading || !truckId) return;

    const { isStale, reason, staleDocIds, missingInLocal, missingOnServer, fieldMismatches } = reconciliation;

    if (isStale) {
      console.warn(`[TruckDashboard:Reconcile] Local state is stale compared to server documents (isStale=true):`, {
        timestamp: new Date().toISOString(),
        truckId,
        isStale,
        reason,
        staleDocIds,
        missingInLocal,
        missingOnServer,
        fieldMismatches,
        serverTimestamp: reconciliation.latestServerTimestamp,
        localTimestamp: reconciliation.latestLocalTimestamp,
        timeDifferenceMs: reconciliation.timeDifferenceMs,
        lastMutationTimestamp,
        timeSinceMutationMs: lastMutationTimestamp ? Date.now() - lastMutationTimestamp : null
      });

      setSyncStatus('reconciling');
      setSyncDiagnosticInfo(reason);

      // Trigger automatic re-fetch to bring local state up to date with latest server documents
      const timer = setTimeout(async () => {
        try {
          console.log(`[TruckDashboard:Reconcile] isStale=true triggered re-fetch from cloud database...`);
          if (remoteBookings.length > 0) {
            updateLocalBookingsState('reconcile_snapshot', remoteBookings);
          } else {
            const fresh = await scheduleService.getSchedulesByTruck(
              truckId, 
              activeStartDate || undefined,
              activeEndDate || undefined,
              statusFilter !== 'all' ? statusFilter : undefined
            );
            updateLocalBookingsState('force_refresh', fresh);
          }
          setSyncStatus('in_sync');
          setSyncDiagnosticInfo(null);
        } catch (fetchErr) {
          console.error('[TruckDashboard:Reconcile] Re-fetch error:', fetchErr);
          setSyncStatus('mismatch');
          setSyncDiagnosticInfo('Re-fetch reconciliation failed');
        }
      }, 400);

      return () => clearTimeout(timer);
    } else {
      setSyncStatus('in_sync');
      setSyncDiagnosticInfo(null);
    }
  }, [reconciliation, bookingsLoading, truckId, remoteBookings, activeStartDate, activeEndDate, statusFilter, updateLocalBookingsState]);

  // Synchronize local schedules with real-time compound query snapshot
  useEffect(() => {
    if (!bookingsLoading && remoteBookings) {
      updateLocalBookingsState('reconcile_snapshot', remoteBookings);
    }
  }, [remoteBookings, bookingsLoading, updateLocalBookingsState]);

  // Interactive diagnostic helper: simulates an out-of-sync booking to test reconciliation detector
  const handleSimulateOutOfSync = () => {
    console.log('[TruckDashboard:Diagnostic] Simulating an out-of-sync booking to test reconciliation...');
    const simulatedStop: Schedule = {
      id: `sim-desync-${Date.now()}`,
      truckId: truckId || 'truck-simulation',
      ownerId: currentUser?.uid || truck?.ownerId || 'owner-sim',
      locationId: locations[0]?.id || 'loc-1',
      date: '2099-12-31',
      startTime: '10:00',
      endTime: '13:00',
      status: 'confirmed',
      createdAt: new Date(Date.now() - 45000).toISOString() as any,
      updatedAt: new Date(Date.now() - 45000).toISOString() as any
    };
    updateLocalBookingsState('mutation_create', prev => [simulatedStop, ...prev]);
    setLastMutationTimestamp(Date.now() - 15000);
    setSyncStatus('mismatch');
    setSyncDiagnosticInfo('Simulation: Injected unsynchronized local stop (testing detector)');
  };

  // Interactive conflict checker helper: simulates an overlapping booking to test the automated conflict detector
  const handleSimulateScheduleOverlap = () => {
    console.log('[TruckDashboard:ConflictChecker] Simulating overlapping bookings to test automated conflict alert...');
    const targetDate = schedules[0]?.date || new Date().toISOString().split('T')[0];
    const baseStop = schedules[0];

    let startA = '11:00';
    let endA = '14:00';
    let startB = '12:30';
    let endB = '15:30';

    if (baseStop) {
      startB = '12:00';
      endB = '15:00';
      const locAlt = locations.find(l => l.id !== baseStop.locationId) || locations[0];
      const simOverlapStop: Schedule = {
        id: `sim-conflict-${Date.now()}`,
        truckId: truckId || baseStop.truckId,
        ownerId: currentUser?.uid || truck?.ownerId || 'sim-owner',
        locationId: locAlt?.id || 'loc-sim-alt',
        date: baseStop.date,
        startTime: startB,
        endTime: endB,
        status: 'confirmed',
        createdAt: new Date().toISOString() as any,
        updatedAt: new Date().toISOString() as any
      };
      updateLocalBookingsState('mutation_create', prev => [simOverlapStop, ...prev]);
      setSuccess(`Simulated an overlapping stop on ${baseStop.date} (${startB} - ${endB}) at ${locAlt?.name || 'Location'}. Check the visual alert above!`);
      return;
    }

    // If no stops exist, create two overlapping stops
    const stop1: Schedule = {
      id: `sim-stop-1-${Date.now()}`,
      truckId: truckId || 'sim-truck',
      ownerId: currentUser?.uid || truck?.ownerId || 'sim-owner',
      locationId: locations[0]?.id || 'loc-1',
      date: targetDate,
      startTime: startA,
      endTime: endA,
      status: 'confirmed',
      createdAt: new Date().toISOString() as any,
      updatedAt: new Date().toISOString() as any
    };
    const stop2: Schedule = {
      id: `sim-stop-2-${Date.now()}`,
      truckId: truckId || 'sim-truck',
      ownerId: currentUser?.uid || truck?.ownerId || 'sim-owner',
      locationId: locations[1]?.id || locations[0]?.id || 'loc-2',
      date: targetDate,
      startTime: startB,
      endTime: endB,
      status: 'confirmed',
      createdAt: new Date().toISOString() as any,
      updatedAt: new Date().toISOString() as any
    };
    updateLocalBookingsState('mutation_create', prev => [stop1, stop2, ...prev]);
    setSuccess(`Simulated two overlapping schedule stops on ${targetDate}. Automated conflict checker is active!`);
  };

  // Manual force-refresh trigger
  const handleForceRefreshBookings = async () => {
    if (!truckId) return;
    console.log(`[TruckDashboard:ManualForceRefresh] Manual sync triggered for truckId: ${truckId}`);
    try {
      setSyncStatus('reconciling');
      const fresh = await scheduleService.getSchedulesByTruck(
        truckId, 
        activeStartDate || undefined,
        activeEndDate || undefined,
        statusFilter !== 'all' ? statusFilter : undefined
      );
      updateLocalBookingsState('force_refresh', fresh);
      setLastMutationTimestamp(Date.now());
      setSuccess('Schedules force-refreshed from cloud database.');
      setTimeout(() => setSyncStatus('in_sync'), 600);
    } catch (e: any) {
      console.error('[TruckDashboard:ManualForceRefresh] Failed to force-refresh:', e);
      setError('Failed to refresh schedules from cloud.');
      setSyncStatus('mismatch');
    }
  };

  // 'Force Reconcile' button handler: resets the local state cache and re-synchronizes with Firestore
  const handleForceReconcile = async () => {
    if (!truckId) return;
    console.log(`[TruckDashboard:ForceReconcile] 'Force Reconcile' requested. Resetting local state cache for truckId: ${truckId}`);
    try {
      setSyncStatus('reconciling');
      setSyncDiagnosticInfo('Resetting local cache and fetching server snapshot...');

      // 1. Purge client-side session/local storage caches
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(`schedules_${truckId}`);
          sessionStorage.removeItem(`ft_cached_schedules_${truckId}`);
          localStorage.removeItem(`schedules_cache_${truckId}`);
          localStorage.removeItem(`ft_cache_bookings_${truckId}`);
        }
      } catch (cacheErr) {
        console.warn('[TruckDashboard:ForceReconcile] Local cache eviction notice:', cacheErr);
      }

      // 2. Fetch fresh server documents from Firestore using the active compound query bounds (truckId, date, status)
      const freshSchedules = await scheduleService.getSchedulesByTruck(
        truckId, 
        activeStartDate || undefined,
        activeEndDate || undefined,
        statusFilter !== 'all' ? statusFilter : undefined
      );

      // 3. Reset local React state with fresh server documents
      updateLocalBookingsState('reconcile_snapshot', freshSchedules);

      // 4. Reset local mutation timestamp to current server snapshot time (or Date.now())
      const serverTime = bookingsLastUpdated || Date.now();
      setLastMutationTimestamp(serverTime);
      setSyncStatus('in_sync');
      setSyncDiagnosticInfo(null);
      setSuccess('Local state cache reset and reconciled with Firestore server snapshot.');
      setTimeout(() => setSuccess(''), 4000);
    } catch (err: any) {
      console.error('[TruckDashboard:ForceReconcile] Failed to force reconcile:', err);
      setError('Failed to force reconcile local state cache.');
      setSyncStatus('mismatch');
      setSyncDiagnosticInfo('Force reconciliation failed');
    }
  };

  useEffect(() => {
    async function loadTruck() {
      if (!truckId || !currentUser) return;
      try {
        const data = await truckService.getTruckById(truckId);
        if (!data) {
          setError('Truck not found.');
          return;
        }
        if (data.ownerId !== currentUser.uid && !isSuperAdmin) {
          setError('Unauthorized. Only the designated truck owner or Master Site Admin can manage this truck.');
          return;
        }
        setTruck(data);
        
        // Fetch all trucks for truck switcher dropdown
        truckService.getTrucksByOwner(currentUser.uid)
          .then(list => setAllOwnerTrucks(list || []))
          .catch(err => console.warn('Could not load owner trucks list:', err));
        
        // Ensure home base config is loaded for distance calculations
        let initialHomeBase = data.homeBaseConfig;
        if (!initialHomeBase) {
          try {
            initialHomeBase = await cateringService.getTruckHomeBase(truckId);
          } catch (e) {
            console.warn('Could not load catering home base:', e);
          }
        }
        
        setFormData({
          ...data,
          specialOffersEnabled: data.specialOffersEnabled ?? true,
          homeBaseAddress: data.homeBaseAddress || initialHomeBase?.address || '',
          homeBaseCity: data.homeBaseCity || initialHomeBase?.city || 'Seattle',
          homeBaseState: data.homeBaseState || initialHomeBase?.state || 'WA',
          homeBaseZip: data.homeBaseZip || initialHomeBase?.zip || '98107',
          homeBaseConfig: initialHomeBase || data.homeBaseConfig,
        });
        
        // Load menu items
        try {
          const items = await menuItemService.getMenuByTruck(truckId);
          setMenuItems(items);
        } catch(e) {
          console.error("Failed to load menu items", e);
        }

        // Load schedules & locations
        try {
          let loadedLocations = await locationService.getAllLocations();
          if (loadedLocations.length === 0) {
            try {
              loadedLocations = await locationService.seedDefaultLocations();
            } catch (seedErr) {
              console.warn("Could not seed locations", seedErr);
            }
          }
          const loadedSchedules = await scheduleService.getSchedulesByTruck(
            truckId, 
            activeStartDate || undefined, 
            activeEndDate || undefined,
            statusFilter !== 'all' ? statusFilter : undefined
          );
          updateLocalBookingsState('initial_load', loadedSchedules);
          setLocations(loadedLocations);
          if (loadedLocations.length > 0) {
            const firstOpen = loadedLocations.find(l => l.status !== 'closed') || loadedLocations[0];
            setScheduleFormData(prev => ({ ...prev, locationId: firstOpen.id }));
          }

          // Fetch subscriber count
          try {
            const count = await subscriptionService.getSubscriberCount(truckId);
            setSubscribersCount(count);
          } catch {
            // non-critical
          }
        } catch(e) {
          console.error("Failed to load schedules/locations", e);
        }
      } catch (err) {
        console.error(err);
        setError('Failed to load food truck data.');
      } finally {
        setLoading(false);
      }
    }
    loadTruck();
  }, [truckId, currentUser]);

  const executeTruckUpdate = async (dataToSave: typeof formData) => {
    if (!truckId) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const baseConfig = dataToSave.homeBaseConfig || {
        address: dataToSave.homeBaseAddress || '5420 Ballard Ave NW',
        city: dataToSave.homeBaseCity || 'Seattle',
        state: dataToSave.homeBaseState || 'WA',
        zip: dataToSave.homeBaseZip || '98107',
        defaultTravelRatePerMile: 2.50,
        defaultFreeRadiusMiles: 15,
        defaultIsRoundTrip: true,
        minTravelFee: 50,
      };

      const updatedBaseConfig = {
        ...baseConfig,
        address: dataToSave.homeBaseAddress ?? baseConfig.address,
        city: dataToSave.homeBaseCity ?? baseConfig.city,
        state: dataToSave.homeBaseState ?? baseConfig.state,
        zip: dataToSave.homeBaseZip ?? baseConfig.zip,
      };

      await truckService.updateTruck(truckId, {
        name: dataToSave.name,
        description: dataToSave.description,
        cuisine: dataToSave.cuisine,
        priceCategory: dataToSave.priceCategory,
        promotionalBadge: dataToSave.promotionalBadge ?? '',
        promoBannerText: dataToSave.promoBannerText ?? '',
        specialOffersEnabled: dataToSave.specialOffersEnabled ?? true,
        phone: dataToSave.phone,
        email: dataToSave.email,
        website: dataToSave.website,
        instagram: dataToSave.instagram,
        logo: dataToSave.logo,
        truckPhoto: dataToSave.truckPhoto,
        menuPhoto: dataToSave.menuPhoto,
        socialMedia: dataToSave.socialMedia,
        homeBaseAddress: dataToSave.homeBaseAddress,
        homeBaseCity: dataToSave.homeBaseCity,
        homeBaseState: dataToSave.homeBaseState,
        homeBaseZip: dataToSave.homeBaseZip,
        homeBaseConfig: updatedBaseConfig,
      });

      // Synchronize with cateringService homeBase cache & firestore doc
      try {
        await cateringService.updateTruckHomeBase(truckId, updatedBaseConfig);
      } catch (homeBaseErr) {
        console.warn('Could not sync catering home base:', homeBaseErr);
      }

      setTruck(prev => prev ? ({ ...prev, ...dataToSave }) : prev);
      setSuccess('Changes saved successfully!');
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  // 500ms debounce for input updates with instant flush capability
  const { run: debouncedSave, flush: flushSave } = useDebouncedCallback(
    (latestData: typeof formData) => executeTruckUpdate(latestData),
    500
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => {
      const updated = { ...prev, [name]: value };
      debouncedSave(updated);
      return updated;
    });
    setSuccess(''); // clear success on edit
  };

  const handleSave = async () => {
    // Immediately bypass debounce delay and commit database write
    flushSave(formData);
  };

  const handleMenuChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setMenuFormData(prev => ({ ...prev, [name]: checked }));
    } else if (type === 'number') {
      setMenuFormData(prev => ({ ...prev, [name]: parseFloat(value) || 0 }));
    } else {
      setMenuFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const saveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!truckId) return;
    try {
      if (editingMenuItem) {
        await menuItemService.updateMenuItem(editingMenuItem.id, menuFormData);
      } else {
        await menuItemService.createMenuItem({
          ...menuFormData,
          truckId,
          name: menuFormData.name || '',
          description: menuFormData.description || '',
          price: menuFormData.price || 0,
          category: menuFormData.category || 'Mains',
          isAvailable: menuFormData.isAvailable ?? true,
        } as Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'>);
      }
      
      const items = await menuItemService.getMenuByTruck(truckId);
      setMenuItems(items);
      setShowMenuItemForm(false);
      setEditingMenuItem(null);
      setMenuFormData({ name: '', description: '', price: 0, category: 'Mains', isAvailable: true });
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to save menu item');
    }
  };

  const deleteMenuItem = async (id: string) => {
    if (!truckId || !window.confirm('Are you sure you want to delete this menu item?')) return;
    try {
      await menuItemService.deleteMenuItem(id);
      setMenuItems(prev => prev.filter(item => item.id !== id));
    } catch (err: any) {
      console.error(err);
      alert('Failed to delete menu item');
    }
  };

  const editMenuItem = (item: MenuItem) => {
    setEditingMenuItem(item);
    setMenuFormData(item);
    setShowMenuItemForm(true);
  };

  const [showMissingShiftOverrideWarning, setShowMissingShiftOverrideWarning] = useState(false);
  const [scheduleFormError, setScheduleFormError] = useState<string | null>(null);

  useEffect(() => {
    setShowMissingShiftOverrideWarning(false);
    setScheduleFormError(null);
  }, [scheduleFormData.locationId, scheduleFormData.date, showScheduleForm]);

  const handleScheduleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setScheduleFormData(prev => ({ ...prev, [name]: value }));
  };

  const executeSaveSchedule = async (overrideConfirmed: boolean) => {
    if (!truckId || !currentUser) return;
    setScheduleFormError(null);
    const todayStr = new Date().toISOString().split('T')[0];
    if (scheduleFormData.date && scheduleFormData.date < todayStr) {
      setScheduleFormError(`Cannot schedule for a date in the past (${scheduleFormData.date}). Please select today or a future date.`);
      return;
    }

    const targetLocId = scheduleFormData.locationId || locations[0]?.id || '';
    const targetDate = scheduleFormData.date || '';
    const targetLoc = locations.find(l => l.id === targetLocId);
    const isGhostLoc = Boolean(targetLoc?.isGhost || targetLoc?.managerUserId === 'GHOST_UNCLAIMED');

    if (isGhostLoc && !isSuperAdmin) {
      setScheduleFormError(
        `Only Super Admins are allowed to book food trucks at unclaimed Ghost Locations ("${targetLoc?.name || 'Ghost Hub'}").`
      );
      return;
    }

    if (!editingSchedule && targetLocId && targetDate && !(isSuperAdmin && isGhostLoc) && !overrideConfirmed) {
      const hasShifts = await bookableSpotService.hasActiveShiftsForDate(targetLocId, targetDate, isSuperAdmin);
      if (!hasShifts) {
        if (isSuperAdmin) {
          setShowMissingShiftOverrideWarning(true);
        } else {
          setScheduleFormError(
            `Spots at "${targetLoc?.name || 'this location'}" are locked on ${targetDate}. A shift must be created in the Shift & Pricing Coordinator before booking.`
          );
        }
        return;
      }
    }

    try {
      if (editingSchedule) {
        await scheduleService.updateSchedule(editingSchedule.id, scheduleFormData);
      } else {
        await scheduleService.createSchedule({
          ...scheduleFormData,
          truckId,
          ownerId: currentUser.uid,
          locationId: targetLocId,
          date: targetDate,
          startTime: scheduleFormData.startTime || '',
          endTime: scheduleFormData.endTime || '',
          isGhostShift: isGhostLoc,
          superAdminOverrideConfirmed: Boolean(isSuperAdmin && (isGhostLoc || overrideConfirmed))
        } as Omit<Schedule, 'id' | 'createdAt' | 'updatedAt'> & { isGhostShift?: boolean; superAdminOverrideConfirmed?: boolean });
      }
      
      const updatedSchedules = await scheduleService.getSchedulesByTruck(truckId, activeMinBookingDate || undefined);
      updateLocalBookingsState(editingSchedule ? 'mutation_update' : 'mutation_create', updatedSchedules);
      setLastMutationTimestamp(Date.now());

      // Automated email notification dispatch
      let notifMessage = '';
      if (notifySubscribersOnSchedule && truck) {
        if (targetLoc) {
          try {
            const notifRes = await emailNotificationService.sendLocationUpdateNotification({
              truck,
              location: targetLoc,
              date: scheduleFormData.date || '',
              startTime: scheduleFormData.startTime,
              endTime: scheduleFormData.endTime,
              triggerType: editingSchedule ? 'schedule_updated' : 'schedule_created',
              customNote: scheduleNotificationNote.trim() || undefined
            });
            if (notifRes.sentCount > 0) {
              notifMessage = ` and automatically emailed location alert to ${notifRes.sentCount} subscriber${notifRes.sentCount > 1 ? 's' : ''}!`;
            }
          } catch (notifErr) {
            console.warn('Could not dispatch notifications:', notifErr);
          }
        }
      }

      setShowMissingShiftOverrideWarning(false);
      setShowScheduleForm(false);
      setEditingSchedule(null);
      setScheduleNotificationNote('');
      setScheduleFormData({
        locationId: locations[0]?.id || '',
        date: new Date().toISOString().split('T')[0],
        startTime: '11:00',
        endTime: '14:00'
      });

      setSuccess(`Schedule ${editingSchedule ? 'updated' : 'created'} successfully${notifMessage}`);
    } catch (err: any) {
      console.error(err);
      setScheduleFormError(err.message || 'Failed to save schedule');
    }
  };

  const saveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeSaveSchedule(false);
  };

  const handleCreateCustomLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim() || !newLocAddress.trim()) return;
    setCreatingLocation(true);
    try {
      const newId = await locationService.createLocation(newLocName, newLocAddress);
      const updatedLocs = await locationService.getAllLocations();
      setLocations(updatedLocs);
      setScheduleFormData(prev => ({ ...prev, locationId: newId }));
      setShowNewLocModal(false);
      setNewLocName('');
      setNewLocAddress('');
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to create location');
    } finally {
      setCreatingLocation(false);
    }
  };

  const deleteSchedule = async (id: string) => {
    if (!truckId) return;
    try {
      await scheduleService.deleteSchedule(id);
      updateLocalBookingsState('mutation_delete', prev => prev.filter(s => s.id !== id));
      setLastMutationTimestamp(Date.now());
    } catch (err: any) {
      console.error("Cancellation Error details:", err);
    }
  };

  const editSchedule = (item: Schedule) => {
    setEditingSchedule(item);
    setScheduleFormData(item);
    setShowScheduleForm(true);
  };

  const handleUpdateBookingStatus = async (id: string, newStatus: Schedule['status']) => {
    if (!truckId) return;
    try {
      await scheduleService.updateSchedule(id, { status: newStatus });
      updateLocalBookingsState('mutation_update', prev =>
        prev.map(s => s.id === id ? { ...s, status: newStatus } : s)
      );
      setSelectedBookingForModal(prev => prev && prev.id === id ? { ...prev, status: newStatus } : prev);
      setLastMutationTimestamp(Date.now());
      setSuccess(`Booking marked as ${newStatus}.`);
      setTimeout(() => setSuccess(''), 3500);
    } catch (err: any) {
      console.error("Cancellation Error details:", err);
    }
  };

  const handleOpenBookingModal = (item: Schedule) => {
    setSelectedBookingForModal(item);
    setIsBookingModalOpen(true);
  };

  const handleSaveBookingNotes = async (
    id: string,
    notes: string,
    contactUpdates?: {
      contactName?: string;
      contactPhone?: string;
      contactEmail?: string;
      eventName?: string;
    }
  ) => {
    if (!truckId) return;
    const updatePayload: Partial<Schedule> = { notes, ...contactUpdates };
    await scheduleService.updateSchedule(id, updatePayload);
    updateLocalBookingsState('mutation_update', prev =>
      prev.map(s => s.id === id ? { ...s, ...updatePayload } : s)
    );
    setSelectedBookingForModal(prev => prev && prev.id === id ? { ...prev, ...updatePayload } : prev);
    setLastMutationTimestamp(Date.now());
  };

  const allMasterNavItems = [
    {
      id: 'profile',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.profile.title']?.content || 'Basic Profile',
      icon: TruckIcon,
      badgeText: 'Identity',
      badgeVariant: 'slate',
      description: navCopyBlocks['nav.profile.desc']?.content || 'Truck identity, cuisine, phone & home base'
    },
    {
      id: 'special-offers',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.special-offers.title']?.content || 'Special Offers',
      icon: Sparkles,
      badgeText: formData.specialOffersEnabled === false ? 'Off' : 'Active',
      badgeVariant: formData.specialOffersEnabled === false ? 'slate' : 'amber',
      description: navCopyBlocks['nav.special-offers.desc']?.content || 'Promotional banner strip, daily specials & toggle'
    },
    {
      id: 'menu',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.menu.title']?.content || 'Menu Dashboard',
      icon: Utensils,
      badgeText: `${menuItems.length} Items`,
      badgeVariant: 'emerald',
      description: navCopyBlocks['nav.menu.desc']?.content || 'Food items, pricing & availability'
    },
    {
      id: 'menu-packages',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.menu-packages.title']?.content || 'Manage Menu Packages',
      icon: Package,
      badgeText: 'Bundles',
      badgeVariant: 'amber',
      description: navCopyBlocks['nav.menu-packages.desc']?.content || 'Catering packages, set meal bundles & bulk event options'
    },
    {
      id: 'schedule',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.schedule.title']?.content || 'Schedule & Spots',
      icon: Calendar,
      badgeText: scheduleConflicts.length > 0 ? `${scheduleConflicts.length} Conflict${scheduleConflicts.length > 1 ? 's' : ''}` : `${schedules.length} Stops`,
      badgeVariant: scheduleConflicts.length > 0 ? 'rose' : 'purple',
      description: navCopyBlocks['nav.schedule.desc']?.content || 'Parking dates, spot bookings & conflict alerts'
    },
    {
      id: 'qr-sign',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.qr-sign.title']?.content || 'QR Code Studio',
      icon: QrCode,
      badgeText: 'STUDIO',
      badgeVariant: 'amber',
      description: navCopyBlocks['nav.qr-sign.desc']?.content || 'Printable window signs & scan analytics'
    },
    {
      id: 'media',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.media.title']?.content || 'Media & Photos',
      icon: ImageIcon,
      badgeText: 'Vault',
      badgeVariant: 'slate',
      description: navCopyBlocks['nav.media.desc']?.content || 'Logo, hero banner & menu photo vault'
    },
    {
      id: 'label-studio',
      defaultGroup: 'Core Operations',
      label: navCopyBlocks['nav.label-studio.title']?.content || 'Label Studio',
      icon: Tag,
      badgeText: 'Labels',
      badgeVariant: 'indigo',
      description: navCopyBlocks['nav.label-studio.desc']?.content || 'Printable food labels, ingredient stickers & QR barcodes'
    },
    {
      id: 'social',
      defaultGroup: 'Marketing & CRM',
      label: navCopyBlocks['nav.social.title']?.content || 'Social Auto-Publisher',
      icon: Share2,
      badgeText: 'AI Powered',
      badgeVariant: 'purple',
      description: navCopyBlocks['nav.social.desc']?.content || 'Automated social drop announcements'
    },
    {
      id: 'subscribers',
      defaultGroup: 'Marketing & CRM',
      label: navCopyBlocks['nav.subscribers.title']?.content || 'Subscribers & CRM',
      icon: Bell,
      badgeText: `${subscribersCount}`,
      badgeVariant: 'indigo',
      description: navCopyBlocks['nav.subscribers.desc']?.content || 'Diner follower list, email alerts & campaigns'
    },
    {
      id: 'reviews',
      defaultGroup: 'Marketing & CRM',
      label: navCopyBlocks['nav.reviews.title']?.content || 'Reviews & Rating Sync',
      icon: Star,
      badgeText: 'Google & Yelp',
      badgeVariant: 'amber',
      description: navCopyBlocks['nav.reviews.desc']?.content || 'Public feedback, ratings & review sync'
    },
    {
      id: 'messaging',
      defaultGroup: 'Marketing & CRM',
      label: navCopyBlocks['nav.messaging.title']?.content || 'Live Messenger',
      icon: MessageSquare,
      badgeText: 'Direct Chat',
      badgeVariant: 'emerald',
      liveDot: true,
      description: navCopyBlocks['nav.messaging.desc']?.content || 'Real-time customer & coordinator chat'
    },
    {
      id: 'analytics',
      defaultGroup: 'Financials',
      label: navCopyBlocks['nav.analytics.title']?.content || 'Analytics & Trends',
      icon: BarChart2,
      badgeText: 'Recharts',
      badgeVariant: 'indigo',
      description: navCopyBlocks['nav.analytics.desc']?.content || 'Revenue velocity, ticket size & telemetry'
    },
    {
      id: 'catering',
      defaultGroup: 'Financials',
      label: navCopyBlocks['nav.catering.title']?.content || 'Catering RFPs & Bids',
      icon: UtensilsCrossed,
      badgeText: 'Marketplace',
      badgeVariant: 'amber',
      description: navCopyBlocks['nav.catering.desc']?.content || 'Corporate RFPs, bids & custom quotes'
    },
    {
      id: 'invoice-branding',
      defaultGroup: 'Financials',
      label: navCopyBlocks['nav.invoice-branding.title']?.content || 'Invoice Branding',
      icon: FileText,
      badgeText: 'Invoice',
      badgeVariant: 'emerald',
      description: navCopyBlocks['nav.invoice-branding.desc']?.content || 'Custom invoice templates, payment terms & logo styling'
    },
    {
      id: 'compliance',
      defaultGroup: 'Support',
      label: navCopyBlocks['nav.compliance.title']?.content || 'Compliance Vault',
      icon: ShieldCheck,
      badgeText: 'Vault',
      badgeVariant: 'emerald',
      description: navCopyBlocks['nav.compliance.desc']?.content || 'Health permits, commissary proof & insurance'
    }
  ];

  const sortedMasterNavItems = useMemo(() => {
    if (!customLinkOrder || customLinkOrder.length === 0) return allMasterNavItems;
    return [...allMasterNavItems].sort((a, b) => {
      const idxA = customLinkOrder.indexOf(a.id);
      const idxB = customLinkOrder.indexOf(b.id);
      if (idxA === -1 && idxB === -1) return 0;
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    });
  }, [allMasterNavItems, customLinkOrder]);

  const visibleCategories = navCategories.filter(c => c.visible !== false);

  const truckNavGroups = visibleCategories.map(cat => ({
    groupName: cat.name,
    icon: getCategoryIconComponent(cat.icon),
    items: sortedMasterNavItems.filter(item => {
      const assignedGroup = navCopyBlocks[`nav.${item.id}.group`]?.content || item.defaultGroup;
      const isSubVisible = navCopyBlocks[`nav.${item.id}.visible`]?.content !== 'false';
      return assignedGroup === cat.name && isSubVisible;
    })
  }));

  const allTruckNavItems = truckNavGroups.flatMap(g => g.items);

  const pinnedNavItems = sortedMasterNavItems.filter((item) => {
    const isSubVisible = navCopyBlocks[`nav.${item.id}.visible`]?.content !== 'false';
    return pinnedToolIds.includes(item.id) && isSubVisible;
  });

  if (loading) return <div className="animate-pulse space-y-4"><div className="h-8 bg-slate-200 w-1/4 rounded"></div></div>;
  if (error && !truck) return <div className="text-red-600">{error}</div>;
  if (!truck) return null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 w-full min-w-0 overflow-x-hidden">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/portal" className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors">
            <ArrowLeft className="h-6 w-6" />
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">{truck.name}</h1>
            <p className="text-sm text-slate-500">Manage your food truck profile and settings.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsQrModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-extrabold rounded-md shadow-sm transition-colors cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            <span>Window QR Sign</span>
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 p-4 rounded-md flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}
      
      {success && (
        <div className="bg-green-50 border border-green-200 p-4 rounded-md">
          <p className="text-sm text-green-700 font-medium">{success}</p>
        </div>
      )}

      {/* MOBILE NAVIGATION TRIGGER BAR */}
      <div className="lg:hidden bg-slate-900 border border-slate-800 rounded-2xl p-3.5 text-white flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-100 block">
              Active: {allTruckNavItems.find(i => i.id === activeTab || (i.id === 'qr-sign' && activeTab === ('qr-sign' as any)))?.label || 'Analytics & Trends'}
            </span>
            <span className="text-[10px] text-slate-400">Truck Management Tools (4 Groups)</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsMobileNavOpen(!isMobileNavOpen)}
          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <span>{isMobileNavOpen ? 'Close Tools' : 'Truck Tools'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMobileNavOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* MOBILE COLLAPSIBLE NAVIGATION DRAWER */}
      {isMobileNavOpen && (
        <div className="lg:hidden bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3 animate-in fade-in">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-800 flex items-center justify-between">
            <span>Truck Management Tools</span>
            <button
              type="button"
              onClick={() => {
                setIsMobileNavOpen(false);
                setIsCmsNavModalOpen(true);
              }}
              className="text-[10px] text-amber-400 font-bold hover:underline"
            >
              CRM Tool
            </button>
          </div>

          {/* MOBILE QUICK ACCESS PINNED SECTION */}
          {pinnedNavItems.length > 0 && (
            <div className="border border-amber-500/30 rounded-xl overflow-hidden bg-slate-950/80 p-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-black uppercase text-amber-300 pb-1 border-b border-amber-500/20">
                <span className="flex items-center gap-1">
                  <Pin className="w-3 h-3 fill-amber-400" />
                  <span>Quick Access Pinned Tools</span>
                </span>
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {pinnedNavItems.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {pinnedNavItems.map((pItem) => {
                  const PIcon = pItem.icon;
                  const isActive = activeTab === pItem.id || (pItem.id === 'qr-sign' && activeTab === ('qr-sign' as any));
                  return (
                    <button
                      key={`mob-quick-${pItem.id}`}
                      type="button"
                      onClick={() => {
                        handleTabChange(pItem.id as any);
                        setIsMobileNavOpen(false);
                      }}
                      className={`flex items-center justify-between p-2 rounded-xl text-left transition-all cursor-pointer ${
                        isActive
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold'
                          : 'bg-slate-800/80 text-slate-200 hover:bg-slate-800 border border-slate-700/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="text-xs truncate">{pItem.label}</span>
                      </div>
                      <Pin className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {truckNavGroups.map((grp) => {
              const GrpIcon = grp.icon;
              const isGrpExpanded = expandedGroups[grp.groupName] !== false;

              return (
                <div key={grp.groupName} className="border border-slate-800 rounded-xl overflow-hidden bg-slate-900/80">
                  <button
                    type="button"
                    onClick={() => toggleGroup(grp.groupName)}
                    className="w-full flex items-center justify-between p-2.5 text-left bg-slate-800/80 text-slate-200 font-bold text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <GrpIcon className="w-3.5 h-3.5 text-amber-400" />
                      <span>{grp.groupName}</span>
                    </div>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isGrpExpanded ? 'rotate-180' : ''}`} />
                  </button>

                  {isGrpExpanded && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 bg-slate-950/60 border-t border-slate-800">
                      {grp.items.map((item, mItemIdx) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id || (item.id === 'qr-sign' && activeTab === ('qr-sign' as any));
                        return (
                          <div
                            key={item.id}
                            className={`flex items-center justify-between p-2 rounded-xl text-left transition-all ${
                              isActive
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold'
                                : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800 border border-slate-700/50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                handleTabChange(item.id as any);
                                setIsMobileNavOpen(false);
                              }}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                              <span className="text-xs truncate">{item.label}</span>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0 ml-1">
                              {item.badgeText && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-bold">
                                  {item.badgeText}
                                </span>
                              )}

                              <div className="flex items-center bg-slate-900 border border-slate-700 rounded-md overflow-hidden">
                                <button
                                  type="button"
                                  disabled={mItemIdx === 0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveSubLink(item.id, 'up', grp.items);
                                  }}
                                  className="p-1 text-slate-400 hover:text-amber-400 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                                  title="Move link up"
                                >
                                  <ChevronUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={mItemIdx === grp.items.length - 1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveSubLink(item.id, 'down', grp.items);
                                  }}
                                  className="p-1 text-slate-400 hover:text-amber-400 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed border-l border-slate-700"
                                  title="Move link down"
                                >
                                  <ChevronDown className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2-COLUMN DESKTOP LAYOUT (LEFT FLOATING NAVIGATION MENU + MAIN CONTENT) */}
      <div className="flex flex-col lg:flex-row items-start gap-8">
        {/* LEFT-SIDE NAVIGATION MENU CARD */}
        <aside className="hidden lg:block w-96 shrink-0 sticky top-6 self-start max-h-[calc(100vh-2rem)] overflow-y-auto pr-1">
          <div className="bg-slate-900 border border-slate-800 text-slate-100 rounded-2xl p-4 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-600 flex items-center justify-center font-bold text-white shadow-md shadow-amber-950/40">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-bold text-sm text-slate-100 leading-tight">Truck Management Tools</h2>
                  <p className="text-[11px] text-slate-400">{allTruckNavItems.length} Tools in {visibleCategories.length} Categories</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsCmsNavModalOpen(true)}
                className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/30 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                title="CRM Link Customizer - Modify titles and descriptions"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>CRM Tool</span>
              </button>
            </div>

            {/* TRUCK SWITCHER DROPDOWN */}
            {allOwnerTrucks.length > 1 && (
              <div className="space-y-1 bg-slate-800/60 p-2.5 rounded-xl border border-slate-800">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Switch Active Food Truck
                </label>
                <select
                  value={truck.id}
                  onChange={(e) => {
                    const newTruckId = e.target.value;
                    if (newTruckId && newTruckId !== truck.id) {
                      navigate(`/portal/truck/${newTruckId}?tab=${activeTab}`);
                    }
                  }}
                  className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-semibold text-slate-100 focus:ring-2 focus:ring-amber-500 focus:outline-none cursor-pointer"
                >
                  {allOwnerTrucks.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.cuisine || 'Food Truck'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* QUICK ACCESS PINNED TOOLS SECTION */}
            <div className="border border-amber-500/30 rounded-xl overflow-hidden bg-gradient-to-b from-amber-500/10 via-slate-900/90 to-slate-900 shadow-md space-y-1">
              <div className="flex items-center justify-between p-2.5 border-b border-amber-500/20 bg-amber-500/10">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-lg bg-amber-500/20 text-amber-400">
                    <Pin className="w-3.5 h-3.5 fill-amber-400" />
                  </div>
                  <span className="text-xs font-black text-amber-300 tracking-wide uppercase">Quick Access</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                    {pinnedNavItems.length}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 font-medium">Pinned</span>
              </div>

              <div className="p-1 space-y-1 bg-slate-950/40">
                {pinnedNavItems.length === 0 ? (
                  <div className="p-3 text-center text-[11px] text-slate-400">
                    <p className="font-semibold text-slate-300">No pinned tools</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">Click the pin icon on any tool below to pin it here.</p>
                  </div>
                ) : (
                  pinnedNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id || (item.id === 'qr-sign' && activeTab === ('qr-sign' as any));

                    return (
                      <div
                        key={`quick-${item.id}`}
                        className={`w-full flex items-center justify-between p-2 pl-2.5 rounded-lg text-left transition-all relative group ${
                          isActive
                            ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40 shadow-xs'
                            : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/70 border border-transparent'
                        }`}
                      >
                        {isActive && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-amber-400 rounded-r-md" />
                        )}

                        <button
                          type="button"
                          onClick={() => handleTabChange(item.id as any)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className={`p-1.5 rounded-lg shrink-0 transition-transform group-hover:scale-105 ${
                            isActive ? 'bg-amber-500/25 text-amber-400' : 'bg-slate-800 text-amber-400'
                          }`}>
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-semibold truncate">{item.label}</span>
                            <span className="text-[10px] text-slate-400 truncate leading-tight">{item.description}</span>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0 ml-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePinTool(item.id);
                            }}
                            className="p-1 rounded-md text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer"
                            title="Unpin from Quick Access"
                          >
                            <Pin className="w-3.5 h-3.5 fill-amber-400" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* EXPANDABLE CATEGORY GROUPS WITH SUB LINKS */}
            <div className="space-y-2.5 max-h-[calc(100vh-220px)] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800">
              {truckNavGroups.map(group => {
                const GroupIcon = group.icon;
                const isExpanded = expandedGroups[group.groupName] !== false;
                const hasActiveChild = group.items.some(i => activeTab === i.id || (i.id === 'qr-sign' && activeTab === ('qr-sign' as any)));

                return (
                  <div key={group.groupName} className="border border-slate-800/80 rounded-xl overflow-hidden bg-slate-900/60">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.groupName)}
                      className={`w-full flex items-center justify-between p-2.5 text-left transition-colors cursor-pointer ${
                        hasActiveChild ? 'bg-slate-800/80 text-amber-300 font-bold' : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <GroupIcon className={`w-4 h-4 ${hasActiveChild ? 'text-amber-400' : 'text-slate-400'}`} />
                        <span className="text-xs font-bold tracking-tight">{group.groupName}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-400 border border-slate-700 font-medium">
                          {group.items.length}
                        </span>
                      </div>

                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                    </button>

                    {isExpanded && (
                      <div className="p-1 space-y-1 bg-slate-950/40 border-t border-slate-800/60 animate-in fade-in">
                        {group.items.map((item, itemIdx) => {
                          const Icon = item.icon;
                          const isActive = activeTab === item.id || (item.id === 'qr-sign' && activeTab === ('qr-sign' as any));
                          const isPinned = pinnedToolIds.includes(item.id);

                          return (
                            <div
                              key={item.id}
                              className={`w-full flex items-center justify-between p-2 pl-2.5 rounded-lg text-left transition-all relative group ${
                                isActive
                                  ? 'bg-amber-500/15 text-amber-300 font-bold border border-amber-500/30'
                                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                              }`}
                            >
                              {isActive && (
                                <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-amber-400 rounded-r-md" />
                              )}

                              <button
                                type="button"
                                onClick={() => handleTabChange(item.id as any)}
                                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <div className={`p-1.5 rounded-lg shrink-0 transition-transform group-hover:scale-105 ${
                                  isActive ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800/80 text-slate-400 group-hover:text-slate-200'
                                }`}>
                                  <Icon className="w-3.5 h-3.5" />
                                </div>
                                <div className="flex flex-col min-w-0">
                                  <span className="text-xs font-medium truncate">{item.label}</span>
                                  <span className="text-[10px] text-slate-500 truncate leading-tight">{item.description}</span>
                                </div>
                              </button>

                              <div className="flex items-center gap-1 shrink-0 ml-1">
                                {item.badgeText && (
                                  <span className={`text-[9px] px-1.5 py-0.5 font-bold rounded-full ${
                                    item.badgeVariant === 'rose'
                                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse'
                                      : item.badgeVariant === 'amber'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : item.badgeVariant === 'emerald'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : item.badgeVariant === 'indigo'
                                      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                      : item.badgeVariant === 'purple'
                                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                                  }`}>
                                    {item.badgeText}
                                  </span>
                                )}

                                {/* MOVE UP / MOVE DOWN BUTTONS */}
                                <div className="flex items-center bg-slate-900 border border-slate-700/80 rounded-md overflow-hidden shrink-0">
                                  <button
                                    type="button"
                                    disabled={itemIdx === 0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      moveSubLink(item.id, 'up', group.items);
                                    }}
                                    className="p-1 text-slate-400 hover:text-amber-400 hover:bg-slate-800 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed transition-colors"
                                    title="Move link up in list"
                                  >
                                    <ChevronUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={itemIdx === group.items.length - 1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      moveSubLink(item.id, 'down', group.items);
                                    }}
                                    className="p-1 text-slate-400 hover:text-amber-400 hover:bg-slate-800 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed transition-colors border-l border-slate-800"
                                    title="Move link down in list"
                                  >
                                    <ChevronDown className="w-3 h-3" />
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    togglePinTool(item.id);
                                  }}
                                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                                    isPinned
                                      ? 'text-amber-400 hover:bg-amber-500/20'
                                      : 'text-slate-600 hover:text-amber-400 hover:bg-slate-800'
                                  }`}
                                  title={isPinned ? 'Unpin from Quick Access' : 'Pin to Quick Access'}
                                >
                                  <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-400' : ''}`} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* MAIN OPERATIONAL CONTENT COLUMN */}
        <div className="flex-1 min-w-0 space-y-6 w-full">
          {/* GLOBAL CONFLICT NOTIFICATION BANNER (VISIBLE ACROSS OTHER TABS IF CONFLICTS EXIST) */}
          {scheduleConflicts.length > 0 && activeTab !== 'schedule' && (
            <div className="p-3.5 bg-rose-50 border-l-4 border-rose-600 rounded-r-xl shadow-xs flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 animate-bounce" />
                <div>
                  <span className="text-xs font-bold text-rose-900 block">
                    Schedule Conflict Alert: {scheduleConflicts.length} Overlapping Booking{scheduleConflicts.length > 1 ? 's' : ''} Detected
                  </span>
                  <span className="text-[11px] text-rose-700">
                    Your truck has overlapping time commitments on the same date.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleTabChange('schedule')}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-md shadow-2xs transition-colors cursor-pointer"
              >
                Review & Resolve Conflicts
              </button>
            </div>
          )}

      {/* Tab Content */}
      <div className="bg-white shadow-sm rounded-xl border border-slate-200 p-6 md:p-8">
        
        {/* PROFILE TAB */}
        {activeTab === 'profile' && (
          <div className="space-y-8">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Core Identity</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Truck Name</label>
                  <input type="text" name="name" value={formData.name || ''} onChange={handleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Cuisine</label>
                  <input type="text" name="cuisine" value={formData.cuisine || ''} onChange={handleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Price Category</label>
                  <select name="priceCategory" value={formData.priceCategory || ''} onChange={handleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white">
                    <option value="">Select Category</option>
                    <option value="$">$ (Inexpensive)</option>
                    <option value="$$">$$ (Moderate)</option>
                    <option value="$$$">$$$ (Expensive)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">Description</label>
                  <textarea name="description" rows={4} value={formData.description || ''} onChange={handleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                </div>
              </div>
            </div>

            <div className="pt-8 border-t border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Contact & Links</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Phone Number</label>
                  <input type="tel" name="phone" value={formData.phone || ''} onChange={handleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="(555) 555-5555" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Email Address</label>
                  <input type="email" name="email" value={formData.email || ''} onChange={handleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Website</label>
                  <input type="url" name="website" value={formData.website || ''} onChange={handleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="https://yourwebsite.com" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Instagram Handle</label>
                  <div className="mt-1 flex rounded-md shadow-sm">
                    <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-slate-300 bg-slate-50 text-slate-500 sm:text-sm">@</span>
                    <input type="text" name="instagram" value={formData.instagram || ''} onChange={handleChange} className="flex-1 min-w-0 block w-full px-3 py-2 rounded-none rounded-r-md border border-slate-300 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" placeholder="foodtruckname" />
                  </div>
                </div>
              </div>
            </div>

            {/* HOME BASE & COMMISSARY ORIGIN (RAPID QUOTE COMPILER DEFAULT ORIGIN) */}
            <div className="pt-8 border-t border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-amber-500/10 text-amber-600 rounded-lg">
                      <Navigation className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">Home Base Address & Commissary Origin</h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Primary departure depot used by the <strong>Rapid Quote Compiler</strong> to calculate driving mileage, route distance, and per-mile travel fees.
                  </p>
                </div>
                <span className="text-xs font-bold px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full self-start sm:self-auto flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-amber-600" />
                  Auto-Mileage Origin Point
                </span>
              </div>

              <div className="bg-amber-50/40 border border-amber-200/80 rounded-2xl p-5 mb-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Street Address */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                      Home Base Street Address *
                    </label>
                    <div className="relative">
                      <input 
                        type="text" 
                        name="homeBaseAddress" 
                        value={formData.homeBaseAddress || ''} 
                        onChange={handleChange} 
                        className="block w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl shadow-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-sm font-semibold text-slate-900" 
                        placeholder="e.g. 5420 Ballard Ave NW" 
                      />
                      <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    </div>
                  </div>

                  {/* City */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                      City *
                    </label>
                    <input 
                      type="text" 
                      name="homeBaseCity" 
                      value={formData.homeBaseCity || ''} 
                      onChange={handleChange} 
                      className="block w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl shadow-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-sm font-semibold text-slate-900" 
                      placeholder="e.g. Seattle" 
                    />
                  </div>

                  {/* State & Zip */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                        State
                      </label>
                      <input 
                        type="text" 
                        name="homeBaseState" 
                        value={formData.homeBaseState || 'WA'} 
                        onChange={handleChange} 
                        maxLength={2}
                        className="block w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl shadow-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-sm font-semibold text-slate-900 uppercase text-center" 
                        placeholder="WA" 
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                        ZIP *
                      </label>
                      <input 
                        type="text" 
                        name="homeBaseZip" 
                        value={formData.homeBaseZip || ''} 
                        onChange={handleChange} 
                        maxLength={5}
                        className="block w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl shadow-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-sm font-semibold text-slate-900 text-center" 
                        placeholder="98107" 
                      />
                    </div>
                  </div>
                </div>

                {/* Additional Per-Mile Travel Parameters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 mt-4 border-t border-amber-200/60">
                  <div>
                    <label className="block text-2xs font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                      Default Travel Rate ($/mile)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-xs font-bold text-slate-500">$</span>
                      <input 
                        type="number" 
                        step="0.25" 
                        min="0"
                        value={formData.homeBaseConfig?.defaultTravelRatePerMile ?? 2.50} 
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setFormData(prev => {
                            const updatedConfig = {
                              address: prev.homeBaseAddress || '',
                              city: prev.homeBaseCity || 'Seattle',
                              state: prev.homeBaseState || 'WA',
                              zip: prev.homeBaseZip || '98107',
                              defaultTravelRatePerMile: val,
                              defaultFreeRadiusMiles: prev.homeBaseConfig?.defaultFreeRadiusMiles ?? 15,
                              defaultIsRoundTrip: prev.homeBaseConfig?.defaultIsRoundTrip ?? true,
                              minTravelFee: prev.homeBaseConfig?.minTravelFee ?? 50,
                            };
                            const updated = { ...prev, homeBaseConfig: updatedConfig };
                            debouncedSave(updated);
                            return updated;
                          });
                        }}
                        className="block w-full pl-7 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:border-amber-500" 
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-2xs font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                      Free Travel Radius (Miles)
                    </label>
                    <div className="relative">
                      <input 
                        type="number" 
                        step="1" 
                        min="0"
                        value={formData.homeBaseConfig?.defaultFreeRadiusMiles ?? 15} 
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10) || 0;
                          setFormData(prev => {
                            const updatedConfig = {
                              address: prev.homeBaseAddress || '',
                              city: prev.homeBaseCity || 'Seattle',
                              state: prev.homeBaseState || 'WA',
                              zip: prev.homeBaseZip || '98107',
                              defaultTravelRatePerMile: prev.homeBaseConfig?.defaultTravelRatePerMile ?? 2.50,
                              defaultFreeRadiusMiles: val,
                              defaultIsRoundTrip: prev.homeBaseConfig?.defaultIsRoundTrip ?? true,
                              minTravelFee: prev.homeBaseConfig?.minTravelFee ?? 50,
                            };
                            const updated = { ...prev, homeBaseConfig: updatedConfig };
                            debouncedSave(updated);
                            return updated;
                          });
                        }}
                        className="block w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:border-amber-500" 
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-2xs font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                      Round-Trip Mode
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(prev => {
                          const currentVal = prev.homeBaseConfig?.defaultIsRoundTrip ?? true;
                          const updatedConfig = {
                            address: prev.homeBaseAddress || '',
                            city: prev.homeBaseCity || 'Seattle',
                            state: prev.homeBaseState || 'WA',
                            zip: prev.homeBaseZip || '98107',
                            defaultTravelRatePerMile: prev.homeBaseConfig?.defaultTravelRatePerMile ?? 2.50,
                            defaultFreeRadiusMiles: prev.homeBaseConfig?.defaultFreeRadiusMiles ?? 15,
                            defaultIsRoundTrip: !currentVal,
                            minTravelFee: prev.homeBaseConfig?.minTravelFee ?? 50,
                          };
                          const updated = { ...prev, homeBaseConfig: updatedConfig };
                          debouncedSave(updated);
                          return updated;
                        });
                      }}
                      className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        (formData.homeBaseConfig?.defaultIsRoundTrip ?? true)
                          ? 'bg-amber-600 border-amber-700 text-white shadow-xs'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>{(formData.homeBaseConfig?.defaultIsRoundTrip ?? true) ? 'Round-Trip (2x Miles)' : 'One-Way (1x Miles)'}</span>
                    </button>
                  </div>
                </div>

                {/* Resolved Home Base Status Banner */}
                <div className="mt-4 pt-3 border-t border-amber-200/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5 font-medium">
                    <span className="font-bold text-slate-800">Live Origin:</span>
                    <span>
                      {formData.homeBaseAddress 
                        ? `${formData.homeBaseAddress}, ${formData.homeBaseCity || 'Seattle'}, ${formData.homeBaseState || 'WA'} ${formData.homeBaseZip || ''}` 
                        : 'No home base configured (Defaults to Seattle Commissary depot: 5420 Ballard Ave NW, Seattle, WA 98107)'}
                    </span>
                  </div>
                  <span className="text-2xs font-mono bg-white px-2 py-0.5 rounded border border-amber-200 text-amber-900 font-bold">
                    Connected to Rapid Quote Compiler
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SPECIAL OFFERS TAB */}
        {activeTab === 'special-offers' && (
          <div className="space-y-8">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-500" />
                    Special Offers & Promotional Banner
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Customize the orange Special Offer strip displayed on your public truck card in the directory, or toggle it off if your truck does not currently have any special offers.
                  </p>
                </div>

                {/* Toggle Switch for Special Offers */}
                <div className="flex items-center gap-3 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200 self-start sm:self-auto">
                  <div className="text-right">
                    <span className="block text-xs font-bold text-slate-900">
                      {formData.specialOffersEnabled !== false ? 'Special Offers Active' : 'Special Offers Off'}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      {formData.specialOffersEnabled !== false
                        ? 'Displayed on public directory cards'
                        : 'Hidden from public directory cards'}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={formData.specialOffersEnabled !== false}
                    onClick={() => {
                      const nextEnabled = formData.specialOffersEnabled === false;
                      const updated = { ...formData, specialOffersEnabled: nextEnabled };
                      setFormData(updated);
                      executeTruckUpdate(updated);
                    }}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 ${
                      formData.specialOffersEnabled !== false ? 'bg-amber-500' : 'bg-slate-300'
                    }`}
                    title={formData.specialOffersEnabled !== false ? 'Turn off Special Offers' : 'Turn on Special Offers'}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        formData.specialOffersEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {formData.specialOffersEnabled === false && (
                <div className="mt-6 p-4 rounded-xl bg-slate-100 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <XCircle className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Special Offers are currently turned off</h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Your public food truck card and location listings will not display a promotional offer strip until you toggle Special Offers back on.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = { ...formData, specialOffersEnabled: true };
                      setFormData(updated);
                      executeTruckUpdate(updated);
                    }}
                    className="px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-2xs transition-colors shrink-0 cursor-pointer"
                  >
                    Enable Special Offers
                  </button>
                </div>
              )}

              <div className={`mt-6 space-y-6 transition-opacity ${formData.specialOffersEnabled === false ? 'opacity-50' : 'opacity-100'}`}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Offer Badge Label</label>
                    <input
                      type="text"
                      name="promotionalBadge"
                      value={formData.promotionalBadge || ''}
                      onChange={handleChange}
                      placeholder="e.g. Special Offer, Chef's Pick"
                      className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {['Special Offer', 'Chef’s Pick', 'Lunch Deal', 'Catering Promo'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const updated = { ...formData, promotionalBadge: preset };
                            setFormData(updated);
                            debouncedSave(updated);
                          }}
                          className="px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">Special Offer Headline / Message</label>
                    <input
                      type="text"
                      name="promoBannerText"
                      value={formData.promoBannerText || ''}
                      onChange={handleChange}
                      placeholder="e.g. 🔥 Daily Lunch Special: Combo + Drink"
                      className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-amber-500 focus:border-amber-500 sm:text-sm"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[
                        '🔥 Daily Lunch Special: Combo + Drink',
                        '🎉 Book Corporate Catering & Save 10%',
                        '⭐ Chef Highlight: Signature House Recipe',
                        '🚚 Free Delivery on Catering Orders $500+'
                      ].map((presetText) => (
                        <button
                          key={presetText}
                          type="button"
                          onClick={() => {
                            const updated = { ...formData, promoBannerText: presetText };
                            setFormData(updated);
                            debouncedSave(updated);
                          }}
                          className="px-2 py-0.5 text-[11px] font-medium rounded bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition-colors cursor-pointer"
                        >
                          {presetText}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Banner Preview */}
                <div className="pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between max-w-md mb-1.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Live Card Banner Preview
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      formData.specialOffersEnabled !== false
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}>
                      {formData.specialOffersEnabled !== false ? 'Visible on Truck Card' : 'Currently Hidden'}
                    </span>
                  </div>
                  <div className="max-w-md rounded-lg overflow-hidden bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white px-4 py-2.5 flex items-center justify-between gap-2 text-xs shadow-sm">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-extrabold uppercase tracking-wide text-white flex-shrink-0 border border-white/25">
                        <Sparkles className="w-2.5 h-2.5 text-amber-200" />
                        {formData.promotionalBadge || 'Special Offer'}
                      </span>
                      <span className="font-bold truncate text-xs text-amber-50">
                        {formData.promoBannerText || '🔥 Daily Lunch Special: Combo + Drink'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MEDIA TAB */}
        {activeTab === 'media' && (
          <div className="space-y-8">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                <h3 className="text-lg font-semibold text-slate-900">Food Truck Media & Branding</h3>
                <span className="text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-100 self-start sm:self-auto flex items-center gap-1.5">
                  <Crop className="h-3.5 w-3.5" />
                  Interactive Crop & Frame Active
                </span>
              </div>
              <p className="text-sm text-slate-500 mb-6">
                Upload your brand logo and your food truck photo. Click on any uploaded photo to crop, rotate, or reframe it so it displays prominently on your public profile page.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-slate-50/60 p-5 rounded-2xl border border-slate-200/80">
                  <ImageUpload
                    label="Brand Logo"
                    value={formData.logo}
                    circular
                    aspectRatio={1}
                    maxWidth={1200}
                    maxHeight={1200}
                    quality={0.9}
                    onChange={(b64) => setFormData(p => ({ ...p, logo: b64 }))}
                    onClear={() => setFormData(p => ({ ...p, logo: '' }))}
                  />
                  <p className="text-xs text-slate-500 mt-3">
                    Recommended: 1:1 square ratio. This appears in a circular or rounded avatar on search and map cards.
                  </p>
                </div>

                <div className="bg-slate-50/60 p-5 rounded-2xl border border-slate-200/80">
                  <ImageUpload
                    label="Food Truck Vehicle Photo"
                    value={formData.truckPhoto}
                    aspectRatio={16 / 9}
                    maxWidth={2400}
                    maxHeight={1600}
                    quality={0.9}
                    onChange={(b64) => setFormData(p => ({ ...p, truckPhoto: b64 }))}
                    onClear={() => setFormData(p => ({ ...p, truckPhoto: '' }))}
                  />
                  <p className="text-xs text-slate-500 mt-3">
                    Recommended: 16:9 widescreen photo of your truck exterior. This serves as the prominent hero showcase on your profile page.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MENU TAB */}
        {activeTab === 'menu' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Menu Dashboard</h3>
                <p className="text-sm text-slate-500">Manage your menu items, categories, and prices.</p>
              </div>
              <button
                onClick={() => {
                  setEditingMenuItem(null);
                  setMenuFormData({ name: '', description: '', price: 0, category: 'Mains', isAvailable: true });
                  setShowMenuItemForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-medium text-sm rounded-md transition-colors"
              >
                <Plus className="h-4 w-4" />
                Add Menu Item
              </button>
            </div>

            {showMenuItemForm ? (
              <div className="bg-slate-50 p-6 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="text-lg font-medium text-slate-900">{editingMenuItem ? 'Edit Menu Item' : 'New Menu Item'}</h4>
                  <button onClick={() => setShowMenuItemForm(false)} className="text-slate-400 hover:text-slate-600"><XCircle className="h-5 w-5" /></button>
                </div>
                <form onSubmit={saveMenuItem} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="md:col-span-2">
                      <ImageUpload
                        label="Item Photo"
                        value={menuFormData.photo}
                        aspectRatio={1}
                        maxWidth={1200}
                        maxHeight={1200}
                        onChange={(b64) => setMenuFormData(p => ({ ...p, photo: b64 }))}
                        onClear={() => setMenuFormData(p => ({ ...p, photo: '' }))}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Item Name</label>
                      <input type="text" name="name" required value={menuFormData.name || ''} onChange={handleMenuChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Price ($)</label>
                      <input type="number" name="price" step="0.01" min="0" required value={menuFormData.price || ''} onChange={handleMenuChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Category</label>
                      <input type="text" name="category" required value={menuFormData.category || ''} onChange={handleMenuChange} placeholder="e.g. Mains, Sides, Drinks" className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                    </div>
                    <div className="flex items-center mt-6">
                      <input id="isAvailable" name="isAvailable" type="checkbox" checked={menuFormData.isAvailable ?? true} onChange={handleMenuChange} className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded" />
                      <label htmlFor="isAvailable" className="ml-2 block text-sm text-slate-900">
                        Item is currently available
                      </label>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-slate-700">Description</label>
                      <textarea name="description" rows={3} value={menuFormData.description || ''} onChange={handleMenuChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                    <button type="button" onClick={() => setShowMenuItemForm(false)} className="px-4 py-2 border border-slate-300 text-slate-700 bg-white rounded-md text-sm font-medium hover:bg-slate-50 transition-colors">Cancel</button>
                    <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors">Save Item</button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="space-y-6">
                {menuItems.length === 0 ? (
                  <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
                    <ImageIcon className="mx-auto h-12 w-12 text-slate-300" />
                    <h3 className="mt-2 text-sm font-medium text-slate-900">No menu items</h3>
                    <p className="mt-1 text-sm text-slate-500">Get started by adding your first menu item.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {menuItems.map(item => (
                      <div key={item.id} className="flex gap-4 p-4 border border-slate-200 rounded-lg hover:border-slate-300 bg-white shadow-sm transition-all">
                        {item.photo ? (
                          <img src={item.photo} alt={item.name} className="h-24 w-24 object-cover rounded-md flex-shrink-0" />
                        ) : (
                          <div className="h-24 w-24 bg-slate-100 rounded-md flex-shrink-0 flex items-center justify-center">
                            <ImageIcon className="h-8 w-8 text-slate-300" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-start">
                            <h4 className="text-sm font-bold text-slate-900 truncate">{item.name}</h4>
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-800">
                              ${item.price.toFixed(2)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{item.category}</p>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.description}</p>
                          <div className="mt-2 flex items-center justify-between">
                            <span className={`inline-flex items-center text-xs font-medium ${item.isAvailable ? 'text-green-600' : 'text-red-500'}`}>
                              {item.isAvailable ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {item.isAvailable ? 'Available' : 'Sold Out'}
                            </span>
                            <div className="flex items-center gap-1">
                              <button onClick={() => editMenuItem(item)} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"><Edit2 className="h-3.5 w-3.5" /></button>
                              <button onClick={() => deleteMenuItem(item.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"><Trash2 className="h-3.5 w-3.5" /></button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            
            <div className="pt-8 border-t border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-semibold text-slate-900">Full Board Menu Photo</h3>
                <span className="text-xs font-semibold px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md border border-indigo-100">
                  High-Res Zoomable
                </span>
              </div>
              <p className="text-sm text-slate-500 mb-6">
                Upload a high-resolution photo of your entire physical truck menu board. Customers can click to zoom in and read prices and descriptions in full detail.
              </p>
              
              <ImageUpload
                label="High-Resolution Board Menu Image"
                value={formData.menuPhoto}
                maxWidth={2400}
                maxHeight={2400}
                quality={0.88}
                onChange={(b64) => setFormData(p => ({ ...p, menuPhoto: b64 }))}
                onClear={() => setFormData(p => ({ ...p, menuPhoto: '' }))}
              />
            </div>
          </div>
        )}

        {/* SCHEDULE TAB */}
        {activeTab === 'schedule' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-lg font-semibold text-slate-900">Schedule & Routes</h3>
                  {syncStatus === 'in_sync' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-full border border-emerald-200">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Sync Active ({remoteBookings.length})</span>
                      {bookingsLastUpdated && (
                        <span className="text-[10px] text-emerald-600/80 border-l border-emerald-300 pl-1.5 ml-0.5" title={`Last verified at ${new Date(bookingsLastUpdated).toLocaleTimeString()}`}>
                          Updated {new Date(bookingsLastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                      )}
                      {bookingsIsFallback && (
                        <span className="text-[9px] uppercase tracking-wider text-amber-700 bg-amber-100 px-1 rounded font-semibold ml-1">
                          Fallback
                        </span>
                      )}
                    </span>
                  )}
                  {syncStatus === 'reconciling' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-full border border-blue-200 animate-pulse">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      <span>{syncDiagnosticInfo || 'Reconciling...'}</span>
                    </span>
                  )}
                  {syncStatus === 'mismatch' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium text-amber-700 bg-amber-50 rounded-full border border-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      <span>{syncDiagnosticInfo || 'Sync Mismatch'}</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-500 mt-0.5">Plan your upcoming stops and broadcast your locations.</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleSimulateScheduleOverlap}
                  title="Simulate an overlapping booking to test the automated conflict checker visual alert"
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium text-xs rounded-md transition-colors border border-rose-200"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                  <span>Test Conflict Alert</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSyncDiagnostics(prev => !prev)}
                  title="Toggle Firestore synchronization & timestamp diagnostic panel"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 font-medium text-xs rounded-md transition-colors border ${
                    showSyncDiagnostics 
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100' 
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Diagnostics {reconciliation.isStale ? '(!)' : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={handleForceRefreshBookings}
                  title="Force-refresh schedules from Firestore"
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs rounded-md transition-colors border border-slate-200"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'reconciling' ? 'animate-spin text-indigo-600' : 'text-slate-500'}`} />
                  <span>Force Sync</span>
                </button>
                <button
                  onClick={() => handleTabChange('social')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-purple-50 text-purple-700 hover:bg-purple-100 font-semibold text-xs rounded-md transition-colors border border-purple-200"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Broadcast on Social</span>
                </button>
                <button
                  onClick={() => {
                    setEditingSchedule(null);
                    setScheduleFormData({
                      locationId: locations[0]?.id || '',
                      date: new Date().toISOString().split('T')[0],
                      startTime: '11:00',
                      endTime: '14:00'
                    });
                    setShowScheduleForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-medium text-sm rounded-md transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Add Stop
                </button>
              </div>
            </div>

            {/* AUTOMATED SCHEDULE CONFLICT CHECKER VISUAL ALERT */}
            <ScheduleConflictAlert
              conflicts={scheduleConflicts}
              onEditSchedule={editSchedule}
              onDeleteSchedule={deleteSchedule}
            />

            {/* FIRESTORE METADATA & RECONCILIATION DIAGNOSTIC PANEL */}
            {showSyncDiagnostics && (
              <DiagnosticPanel
                serverSnapshotTimestamp={bookingsLastUpdated}
                localStateTimestamp={lastMutationTimestamp}
                lastMutationAction={lastMutationAction}
                remoteBookings={remoteBookings}
                localSchedules={schedules}
                bookingsLoading={bookingsLoading}
                bookingsError={bookingsError}
                bookingsIsFallback={bookingsIsFallback}
                reconciliation={reconciliation}
                syncStatus={syncStatus}
                syncDiagnosticInfo={syncDiagnosticInfo}
                onForceReconcile={handleForceReconcile}
                onSimulateOutOfSync={handleSimulateOutOfSync}
              />
            )}

            {/* COMPREHENSIVE DATE-RANGE PICKER AND STATUS FILTER (PENDING / CONFIRMED / COMPLETED) */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
              {/* ROW 1: STATUS FILTER PILL TABS */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Filter className="h-4 w-4 text-indigo-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Filter By Status</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">Quickly isolate pending requests, confirmed stops, or completed history</p>
                </div>

                {/* Status Switcher Tabs with Dynamic Counts */}
                <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200 flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                      statusFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <span>All Bookings</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      statusFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {statusCounts.all}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter('pending')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                      statusFilter === 'pending'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-amber-800 hover:text-amber-900 hover:bg-amber-100/70'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>Pending</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      statusFilter === 'pending' ? 'bg-white text-amber-900' : 'bg-amber-200 text-amber-900'
                    }`}>
                      {statusCounts.pending}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter('confirmed')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                      statusFilter === 'confirmed'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-emerald-800 hover:text-emerald-900 hover:bg-emerald-100/70'
                    }`}
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    <span>Confirmed</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      statusFilter === 'confirmed' ? 'bg-white text-emerald-900' : 'bg-emerald-200 text-emerald-900'
                    }`}>
                      {statusCounts.confirmed}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter('completed')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                      statusFilter === 'completed'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-blue-800 hover:text-blue-900 hover:bg-blue-100/70'
                    }`}
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    <span>Completed</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      statusFilter === 'completed' ? 'bg-white text-blue-900' : 'bg-blue-200 text-blue-900'
                    }`}>
                      {statusCounts.completed}
                    </span>
                  </button>

                  {statusCounts.cancelled > 0 && (
                    <button
                      type="button"
                      onClick={() => setStatusFilter('cancelled')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                        statusFilter === 'cancelled'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-rose-800 hover:text-rose-900 hover:bg-rose-100/70'
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Cancelled</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        statusFilter === 'cancelled' ? 'bg-white text-rose-900' : 'bg-rose-200 text-rose-900'
                      }`}>
                        {statusCounts.cancelled}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* ROW 2: INTERACTIVE DATE RANGE PICKER & PRESET SELECTORS */}
              <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                {/* Direct Date Range Inputs */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Calendar className="h-4 w-4 text-indigo-600" />
                    <span>Date Range:</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <SleekDatePicker
                      value={customStartDate}
                      onChange={(val) => handleCustomStartDateChange(val)}
                      placeholder="Start date"
                      darkTheme={false}
                    />
                    <span className="text-xs font-bold text-slate-400">to</span>
                    <SleekDatePicker
                      value={customEndDate}
                      onChange={(val) => handleCustomEndDateChange(val)}
                      placeholder="End date"
                      darkTheme={false}
                    />
                    {(customStartDate || customEndDate || dateScope !== 'recent_30') && (
                      <button
                        type="button"
                        onClick={() => handleDatePresetChange('all')}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-medium underline px-1"
                        title="Clear date constraints"
                      >
                        Clear Dates
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick Preset Buttons */}
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-xs text-slate-400 font-medium mr-1">Presets:</span>
                  <div className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200 text-xs font-medium flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleDatePresetChange('today')}
                      className={`px-2 py-1 rounded transition-colors ${dateScope === 'today' ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'}`}
                      title="Filter stops scheduled for today"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDatePresetChange('next_7')}
                      className={`px-2 py-1 rounded transition-colors ${dateScope === 'next_7' ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'}`}
                      title="Filter next 7 days"
                    >
                      Next 7d
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDatePresetChange('next_30')}
                      className={`px-2 py-1 rounded transition-colors ${dateScope === 'next_30' ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'}`}
                      title="Filter next 30 days"
                    >
                      Next 30d
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDatePresetChange('next_90')}
                      className={`px-2 py-1 rounded transition-colors ${dateScope === 'next_90' ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'}`}
                      title="Filter next 90 days"
                    >
                      Next 90d
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDatePresetChange('this_month')}
                      className={`px-2 py-1 rounded transition-colors ${dateScope === 'this_month' ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'}`}
                      title="Filter current calendar month"
                    >
                      This Month
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDatePresetChange('past_30')}
                      className={`px-2 py-1 rounded transition-colors ${dateScope === 'past_30' ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'}`}
                      title="Filter past 30 days"
                    >
                      Past 30d
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDatePresetChange('all')}
                      className={`px-2 py-1 rounded transition-colors ${dateScope === 'all' ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'}`}
                      title="View all history without date bounds"
                    >
                      All Time
                    </button>
                  </div>
                </div>
              </div>

              {/* ROW 3: ACTIVE FILTER FEEDBACK & METRICS */}
              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap text-xs text-slate-500">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-slate-700">
                    Showing <span className="text-indigo-600 font-bold">{displayedSchedules.length}</span> of {schedules.length} bookings
                  </span>
                  {statusFilter !== 'all' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium capitalize">
                      Status: {statusFilter}
                    </span>
                  )}
                  {activeStartDate ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      Window: {activeStartDate} {activeEndDate ? `to ${activeEndDate}` : 'onwards'}
                    </span>
                  ) : (
                    <span className="text-slate-400">All dates included</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {(statusFilter !== 'all' || activeStartDate || activeEndDate) && (
                    <button
                      type="button"
                      onClick={handleResetAllFilters}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 font-semibold transition-colors"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Filters</span>
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200 text-[11px]">
                    <Zap className="h-3 w-3 text-emerald-600" />
                    <span>Compound Index Active: (truckId, date, status)</span>
                  </span>
                </div>
              </div>
            </div>

            {showScheduleForm ? (
              <div className="bg-slate-50 p-6 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="text-lg font-medium text-slate-900">{editingSchedule ? 'Edit Schedule Stop' : 'New Schedule Stop'}</h4>
                  <button onClick={() => setShowScheduleForm(false)} className="text-slate-400 hover:text-slate-600"><XCircle className="h-5 w-5" /></button>
                </div>
                <form onSubmit={saveSchedule} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="md:col-span-2">
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-sm font-medium text-slate-700">Location</label>
                        <button
                          type="button"
                          onClick={() => setShowNewLocModal(true)}
                          className="text-xs text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add New Location
                        </button>
                      </div>
                      <select name="locationId" required value={scheduleFormData.locationId || ''} onChange={handleScheduleChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm">
                        {locations.filter(loc => isSuperAdmin || (!loc.isGhost && loc.managerUserId !== 'GHOST_UNCLAIMED')).length === 0 ? (
                          <option value="" disabled>No locations available yet</option>
                        ) : (
                          locations
                            .filter(loc => isSuperAdmin || (!loc.isGhost && loc.managerUserId !== 'GHOST_UNCLAIMED'))
                            .map(loc => {
                              const isGhost = Boolean(loc.isGhost || loc.managerUserId === 'GHOST_UNCLAIMED');
                              return (
                                <option 
                                  key={loc.id} 
                                  value={loc.id} 
                                  disabled={loc.status === 'closed'}
                                  className={loc.status === 'closed' ? 'text-slate-400 bg-slate-100 italic' : ''}
                                >
                                  {loc.name} - {loc.address} {isGhost ? '👻 [GHOST LOCATION - SUPER ADMIN]' : ''} {loc.status === 'closed' ? '🔒 [CLOSED - NOT ACCEPTING BOOKINGS]' : loc.status === 'maintenance' ? '⚠️ [MAINTENANCE]' : ''}
                                </option>
                              );
                            })
                        )}
                      </select>
                    </div>
                    <div>
                      <SleekDatePicker
                        label="Date"
                        value={scheduleFormData.date || ''}
                        onChange={(val) => setScheduleFormData((prev) => ({ ...prev, date: val }))}
                        required={true}
                        darkTheme={false}
                      />
                      {scheduleFormData.date && scheduleFormData.date < new Date().toISOString().split('T')[0] && (
                        <p className="text-xs text-rose-600 font-bold mt-1">Past dates cannot be scheduled.</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Booking Status</label>
                      <select
                        name="status"
                        value={scheduleFormData.status || 'confirmed'}
                        onChange={handleScheduleChange}
                        className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white"
                      >
                        <option value="confirmed">Confirmed (Scheduled & Active)</option>
                        <option value="pending">Pending (Awaiting Approval / Confirmation)</option>
                        <option value="completed">Completed (Service Concluded)</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <SleekTimePicker
                          label="Start Time"
                          value={scheduleFormData.startTime || ''}
                          onChange={(val) => setScheduleFormData((prev) => ({ ...prev, startTime: val }))}
                          darkTheme={false}
                        />
                      </div>
                      <div>
                        <SleekTimePicker
                          label="End Time"
                          value={scheduleFormData.endTime || ''}
                          onChange={(val) => setScheduleFormData((prev) => ({ ...prev, endTime: val }))}
                          darkTheme={false}
                        />
                      </div>
                    </div>

                    {/* Subscriber Email Notification Options */}
                    <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2.5">
                      <label className="flex items-center gap-2 text-xs font-bold text-indigo-950 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={notifySubscribersOnSchedule}
                          onChange={(e) => setNotifySubscribersOnSchedule(e.target.checked)}
                          className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                        />
                        <span className="flex items-center gap-1.5">
                          <Bell className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Send automated email alert to {subscribersCount} subscriber{subscribersCount === 1 ? '' : 's'}</span>
                        </span>
                      </label>
                      {notifySubscribersOnSchedule && (
                        <div className="pl-6">
                          <input
                            type="text"
                            placeholder="Optional note for subscribers (e.g. 'Fresh brisket ready at 11:30 AM! Parked near the playground.')"
                            value={scheduleNotificationNote}
                            onChange={(e) => setScheduleNotificationNote(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                      )}
                    </div>

                    {/* INLINE REAL-TIME CONFLICT WARNING FOR PROPOSED STOP */}
                    {candidateConflicts.length > 0 && (
                      <div className="md:col-span-2 p-3.5 bg-rose-50 border-2 border-rose-300 rounded-xl space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
                          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 animate-bounce" />
                          <span>Schedule Overlap Warning: This proposed stop conflicts with {candidateConflicts.length} existing booking{candidateConflicts.length > 1 ? 's' : ''}!</span>
                        </div>
                        <div className="space-y-1.5 pl-6">
                          {candidateConflicts.map(cc => (
                            <div key={cc.id} className="text-xs text-rose-800 bg-white/80 p-2 rounded border border-rose-200">
                              <span className="font-semibold">{cc.reason}</span>
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] text-rose-700 pl-6">
                          Adjust the start or end time to avoid overlapping truck commitments.
                        </p>
                      </div>
                    )}
                    {scheduleFormError && (
                      <div className="md:col-span-2 p-3.5 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-2 text-xs font-bold text-rose-800">
                        <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{scheduleFormError}</span>
                      </div>
                    )}

                    {/* SUPER ADMIN WARNING NOTIFICATION WHEN SPOT SHIFT DOES NOT EXIST */}
                    {showMissingShiftOverrideWarning && isSuperAdmin && (
                      <div className="md:col-span-2 p-4 rounded-xl bg-rose-950 text-rose-100 border-2 border-rose-500 shadow-lg space-y-3 animate-in fade-in">
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <span className="text-xs font-black uppercase tracking-wide text-amber-300 block">
                              Super Admin Warning: Spot Shift Does Not Exist
                            </span>
                            <p className="text-xs text-rose-100/90 leading-relaxed">
                              A spot shift has not been created in the <strong>Shift & Pricing Coordinator</strong> for this location on <strong>{scheduleFormData.date}</strong>. Standard users are blocked from booking. Do you want to override this lock and book anyway?
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowMissingShiftOverrideWarning(false)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => executeSaveSchedule(true)}
                            className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            <span>Override & Book Spot</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                    <button type="button" onClick={() => setShowScheduleForm(false)} className="px-4 py-2 border border-slate-300 text-slate-700 bg-white rounded-md text-sm font-medium hover:bg-slate-50 transition-colors">Cancel</button>
                    <button type="submit" disabled={locations.length === 0 || showMissingShiftOverrideWarning} className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50">Save Stop</button>
                  </div>
                </form>
              </div>
            ) : null}

            {showNewLocModal && (
              <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="text-lg font-bold text-slate-900">Add Parking Location</h4>
                    <button onClick={() => setShowNewLocModal(false)} className="text-slate-400 hover:text-slate-600">
                      <XCircle className="h-5 w-5" />
                    </button>
                  </div>
                  <form onSubmit={handleCreateCustomLocation} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Location Name</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Bellevue Downtown Park"
                        value={newLocName}
                        onChange={e => setNewLocName(e.target.value)}
                        className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Street Address</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 10201 NE 4th St, Bellevue, WA 98004"
                        value={newLocAddress}
                        onChange={e => setNewLocAddress(e.target.value)}
                        className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowNewLocModal(false)}
                        className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingLocation}
                        className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {creatingLocation ? 'Adding...' : 'Add Location'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {!showScheduleForm && (
              <div className="space-y-4">
                {/* VIEW MODE TOGGLE (LIST VIEW VS CALENDAR VIEW) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Schedule View:</span>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setScheduleViewMode('list')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                          scheduleViewMode === 'list'
                            ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/80'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <LayoutList className="h-3.5 w-3.5" />
                        <span>List View ({displayedSchedules.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setScheduleViewMode('calendar')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                          scheduleViewMode === 'calendar'
                            ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/80'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>Calendar View</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 hidden md:flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    <span>Click any booking in either view to open complete details, contact info & event notes</span>
                  </p>
                </div>

                {scheduleViewMode === 'calendar' ? (
                  <TruckScheduleCalendarView
                    schedules={displayedSchedules}
                    locations={locations}
                    truck={truck}
                    onSelectBooking={handleOpenBookingModal}
                    onAddBookingAtDate={(dateStr) => {
                      setEditingSchedule(null);
                      setScheduleFormData({
                        locationId: locations[0]?.id || '',
                        date: dateStr,
                        startTime: '11:00',
                        endTime: '14:00',
                        status: 'confirmed'
                      });
                      setShowScheduleForm(true);
                    }}
                    scheduleConflicts={scheduleConflicts}
                  />
                ) : displayedSchedules.length === 0 ? (
                  <div className="text-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    <Calendar className="mx-auto h-12 w-12 text-slate-300" />
                    <h3 className="mt-2 text-base font-semibold text-slate-900">
                      {statusFilter !== 'all' 
                        ? `No ${statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)} Bookings Found` 
                        : 'No scheduled stops found'}
                    </h3>
                    <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                      {statusFilter !== 'all' || activeStartDate || activeEndDate
                        ? `No bookings match your current status filter (${statusFilter}) and date range (${activeStartDate || 'any'} to ${activeEndDate || 'any'}).`
                        : "Add a stop to let customers know where you'll be."}
                    </p>
                    <div className="mt-4 flex items-center justify-center gap-3">
                      {(statusFilter !== 'all' || activeStartDate || activeEndDate) && (
                        <button
                          type="button"
                          onClick={handleResetAllFilters}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                          <span>Reset All Filters</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSchedule(null);
                          setScheduleFormData({
                            locationId: locations[0]?.id || '',
                            date: new Date().toISOString().split('T')[0],
                            startTime: '11:00',
                            endTime: '14:00',
                            status: 'confirmed'
                          });
                          setShowScheduleForm(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add New Stop</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {displayedSchedules.map(item => {
                      const location = locations.find(l => l.id === item.locationId);
                      const itemConflict = scheduleConflicts.find(c => c.bookingA.id === item.id || c.bookingB.id === item.id);
                      const otherBooking = itemConflict ? (itemConflict.bookingA.id === item.id ? itemConflict.bookingB : itemConflict.bookingA) : null;
                      const otherLocation = otherBooking ? locations.find(l => l.id === otherBooking.locationId) : null;
                      const effectiveStatus = getEffectiveStatus(item);

                      return (
                        <div 
                          key={item.id} 
                          className={`flex flex-col p-4 border rounded-xl bg-white shadow-xs transition-all ${
                            itemConflict 
                              ? 'border-rose-400 ring-2 ring-rose-400/40 bg-rose-50/20' 
                              : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            {itemConflict && (
                              <div className="mb-2.5 p-2 bg-rose-100 border border-rose-300 rounded-lg text-xs font-semibold text-rose-900 flex items-center justify-between">
                                <span className="flex items-center gap-1.5 truncate">
                                  <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0 animate-pulse" />
                                  <span className="truncate">
                                    Overlap: {otherLocation?.name || 'Another Stop'} ({otherBooking?.startTime}–{otherBooking?.endTime})
                                  </span>
                                </span>
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-600 text-white uppercase tracking-wider shrink-0 ml-1">
                                  Conflict
                                </span>
                              </div>
                            )}

                            {/* Header: Date, Time & Status Badge */}
                            <div className="flex justify-between items-start gap-2">
                              <div 
                                onClick={() => handleOpenBookingModal(item)}
                                className="cursor-pointer group/title"
                                title="Click to view full booking details"
                              >
                                <h4 className="text-sm font-bold text-slate-900 truncate group-hover/title:text-indigo-600 transition-colors">
                                  {item.eventName || (new Date(item.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}
                                </h4>
                                <div className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                                  <Clock className="h-3 w-3 text-slate-400" />
                                  <span>{item.startTime} - {item.endTime}</span>
                                  {item.spotNumber && (
                                    <span className="ml-1 text-[10px] font-bold px-1.5 bg-slate-100 text-slate-600 rounded">
                                      Spot #{item.spotNumber}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Status Badge */}
                              <div>
                                {effectiveStatus === 'pending' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-xs">
                                    <Clock className="h-3 w-3 text-amber-600" />
                                    <span>Pending</span>
                                  </span>
                                )}
                                {effectiveStatus === 'confirmed' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-xs">
                                    <CheckCircle className="h-3 w-3 text-emerald-600" />
                                    <span>Confirmed</span>
                                  </span>
                                )}
                                {effectiveStatus === 'completed' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300 shadow-xs">
                                    <CheckCircle className="h-3 w-3 text-blue-600" />
                                    <span>Completed</span>
                                  </span>
                                )}
                                {effectiveStatus === 'cancelled' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 shadow-xs">
                                    <XCircle className="h-3 w-3 text-rose-600" />
                                    <span>Cancelled</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Location Details */}
                            <div 
                              onClick={() => handleOpenBookingModal(item)}
                              className="cursor-pointer"
                              title="Click to view full booking details"
                            >
                              <p className="text-xs text-slate-900 font-semibold mt-3 flex items-center gap-1.5 hover:text-indigo-600 transition-colors">
                                <MapPin className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                                <span className="truncate">{location?.name || 'Unknown Location'}</span>
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5 pl-5 truncate">{location?.address}</p>

                              {/* Contact Snapshot if available */}
                              {(item.contactName || location?.contactName) && (
                                <p className="text-[11px] text-slate-600 mt-1.5 pl-5 flex items-center gap-1.5 truncate">
                                  <UserIcon className="h-3 w-3 text-slate-400 shrink-0" />
                                  <span className="truncate">Contact: <strong>{item.contactName || location?.contactName}</strong></span>
                                  {(item.contactPhone || location?.contactPhone) && (
                                    <span className="text-slate-400">({item.contactPhone || location?.contactPhone})</span>
                                  )}
                                </p>
                              )}

                              {item.notes && (
                                <p className="text-[11px] text-slate-600 mt-2 bg-slate-50 p-2 rounded-md border border-slate-100 italic line-clamp-2">
                                  "{item.notes}"
                                </p>
                              )}
                            </div>

                            {/* Quick Status Action Bar */}
                            <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {/* Interactive Booking Details Button */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenBookingModal(item)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors shadow-2xs"
                                  title="View complete event details, contact info, and custom notes in interactive modal"
                                >
                                  <Info className="h-3 w-3 text-indigo-600" />
                                  <span>Details & Notes</span>
                                </button>

                                {effectiveStatus === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateBookingStatus(item.id, 'confirmed')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors"
                                    title="Confirm this pending booking"
                                  >
                                    <CheckCircle className="h-3 w-3" />
                                    <span>Confirm</span>
                                  </button>
                                )}
                                {effectiveStatus === 'confirmed' && (
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateBookingStatus(item.id, 'completed')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                                    title="Mark service completed"
                                  >
                                    <CheckCircle className="h-3 w-3 text-blue-600" />
                                    <span>Complete</span>
                                  </button>
                                )}

                                {/* Status Switcher Dropdown */}
                                <select
                                  value={effectiveStatus}
                                  onChange={(e) => handleUpdateBookingStatus(item.id, e.target.value as any)}
                                  className="text-[11px] font-medium py-1 px-1.5 rounded border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                                  title="Change booking status"
                                >
                                  <option value="pending">Pending</option>
                                  <option value="confirmed">Confirmed</option>
                                  <option value="completed">Completed</option>
                                  <option value="cancelled">Cancelled</option>
                                </select>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => {
                                    setTargetSocialScheduleId(item.id);
                                    handleTabChange('social');
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded transition-colors border border-purple-200"
                                  title="Share stop to social feeds"
                                >
                                  <Share2 className="h-3 w-3" />
                                  <span>Broadcast</span>
                                </button>
                                <button onClick={() => editSchedule(item)} title="Edit stop" className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"><Edit2 className="h-3.5 w-3.5" /></button>
                                <button onClick={() => deleteSchedule(item.id)} title="Delete stop" className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"><Trash2 className="h-3.5 w-3.5" /></button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* INTERACTIVE BOOKING DETAILS MODAL */}
            <BookingDetailsModal
              isOpen={isBookingModalOpen}
              onClose={() => setIsBookingModalOpen(false)}
              booking={selectedBookingForModal}
              location={locations.find(l => l.id === selectedBookingForModal?.locationId)}
              truck={truck}
              onStatusChange={handleUpdateBookingStatus}
              onSaveNotes={handleSaveBookingNotes}
              onEdit={(b) => editSchedule(b)}
              onDelete={(id) => deleteSchedule(id)}
              onBroadcast={(id) => {
                setTargetSocialScheduleId(id);
                handleTabChange('social');
              }}
            />
          </div>
        )}

        {/* ANALYTICS & TRENDS DASHBOARD TAB */}
        {activeTab === 'analytics' && truck && (
          <div className="pt-2">
            <AnalyticsDashboardTab
              truck={truck}
              subscribersCount={subscribersCount}
              onNavigateTab={(tab) => setActiveTab(tab as any)}
            />
          </div>
        )}

        {/* CATERING RFPs & BIDDING TAB */}
        {activeTab === 'catering' && truck && (
          <div className="pt-2">
            <OwnerCateringBiddingTab 
              truckId={truck.id}
              ownerId={currentUser?.uid}
            />
          </div>
        )}

        {/* COMPLIANCE VAULT TAB */}
        {activeTab === 'compliance' && truck && (
          <div className="pt-2">
            <OwnerComplianceVault 
              initialTruckId={truck.id} 
            />
          </div>
        )}

        {/* SOCIAL AUTO-PUBLISHER TAB */}
        {activeTab === 'social' && (
          <div className="pt-2">
            <SocialPublisher 
              initialTruckId={truckId} 
              initialScheduleId={targetSocialScheduleId} 
            />
          </div>
        )}

        {/* EMAIL ALERTS & SUBSCRIBERS TAB */}
        {activeTab === 'subscribers' && truck && (
          <div className="pt-2">
            <SubscribersDashboardTab
              truck={truck}
              locations={locations}
              ownerEmail={currentUser?.email}
            />
          </div>
        )}

        {/* REAL-TIME MESSENGER HUB TAB */}
        {activeTab === 'messaging' && (
          <div className="pt-2">
            <OwnerMessagingHubTab
              truck={truck}
              onNavigateToFollowers={() => setActiveTab('subscribers')}
            />
          </div>
        )}

        {/* REVIEWS & REPUTATION SYNC TAB */}
        {activeTab === 'reviews' && truck && (
          <div className="pt-2">
            <OwnerReviewSyncTab
              truck={truck}
              onTruckUpdated={(updatedTruck) => {
                setTruck(updatedTruck);
                setFormData(updatedTruck);
              }}
            />
          </div>
        )}

        {/* WINDOW QR SIGN & STUDIO MANAGEMENT TAB */}
        {activeTab === ('qr-sign' as any) && truck && (
          <div className="pt-2">
            <EmbeddedQrCodeStudio
              truck={truck}
              onConfigSaved={() => {
                setSuccess('QR Code configuration saved to Firestore!');
                setTimeout(() => setSuccess(''), 4000);
              }}
            />
          </div>
        )}

        {/* MANAGE MENU PACKAGES TAB (CATERING PACKAGE BUILDER) */}
        {activeTab === 'menu-packages' && truck && (
          <div className="pt-2">
            <SavedPackagesCRUDManager
              isOpen={true}
              truckId={truck.id}
              truckName={truck.name}
              isStandalonePage={true}
            />
          </div>
        )}

        {/* INVOICE BRANDING (CATERING RFP INVOICE CUSTOMIZER) TAB */}
        {activeTab === 'invoice-branding' && truck && (
          <div className="pt-2">
            <div className="bg-slate-900 border border-slate-800 text-white rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center space-x-3">
                  <div className="p-3 bg-amber-500/10 text-amber-400 rounded-2xl border border-amber-500/20">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h2 className="text-xl font-black tracking-tight">Catering Invoice Branding & Styling</h2>
                      <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-black uppercase">
                        Catering RFP Module
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Customize your truck's official B2B catering invoices, color themes, logo layout, deposit rules, tax rates, and payment terms.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsInvoiceCustomizerModalOpen(true)}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl shadow-md transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Palette className="w-4 h-4" />
                  <span>Launch Invoice Customizer</span>
                </button>
              </div>
            </div>

            <InvoiceVisualCustomizerModal
              isOpen={isInvoiceCustomizerModalOpen || activeTab === 'invoice-branding'}
              onClose={() => {
                setIsInvoiceCustomizerModalOpen(false);
                if (activeTab === 'invoice-branding') {
                  handleTabChange('catering');
                }
              }}
              truckId={truck.id}
              truckName={truck.name}
            />
          </div>
        )}

        {/* LABEL STUDIO (PRINTABLE SIGNAGE & QR CODES IN OWNER PANEL) TAB */}
        {activeTab === 'label-studio' && truck && (
          <div className="pt-2">
            <EmbeddedQrCodeStudio
              truck={truck}
              initialTab="signage"
              onConfigSaved={() => {
                setSuccess('QR & Label Signage configuration saved to Firestore!');
                setTimeout(() => setSuccess(''), 4000);
              }}
            />
          </div>
        )}

        {/* Truck Window QR Code Sign Studio Modal */}
        {truck && isQrModalOpen && (
          <TruckQrCodeStudioModal
            truck={truck}
            isOpen={isQrModalOpen}
            onClose={() => setIsQrModalOpen(false)}
          />
        )}

        </div>
      </div>
      </div>

      {/* CRM LINK CUSTOMIZER MODAL */}
      <TruckNavLinksCmsModal
        isOpen={isCmsNavModalOpen}
        onClose={() => setIsCmsNavModalOpen(false)}
      />
    </div>
  );
}
