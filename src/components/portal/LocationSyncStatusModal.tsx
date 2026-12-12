import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Zap, 
  MapPin, 
  Truck, 
  Calendar, 
  Clock, 
  Database, 
  Activity, 
  Sparkles, 
  ShieldCheck, 
  X, 
  ExternalLink,
  ChevronRight,
  Filter,
  CheckCircle
} from 'lucide-react';
import { Location, Truck as TruckType, BookingRequest } from '../../types';
import { scheduleSyncService, SyncAuditReport, SyncAuditItem } from '../../services/scheduleSyncService';
import { audioChime } from '../../utils/audioChime';

interface LocationSyncStatusPillProps {
  locations: Location[];
  trucks?: TruckType[];
  bookingRequests?: BookingRequest[];
  onOpenModal: () => void;
  className?: string;
}

export function LocationSyncStatusPill({
  locations,
  trucks = [],
  bookingRequests = [],
  onOpenModal,
  className = ''
}: LocationSyncStatusPillProps) {
  const [report, setReport] = useState<SyncAuditReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [secondsAgo, setSecondsAgo] = useState<number>(0);

  // Run audit on mount and when underlying data changes
  const runAudit = useCallback(async () => {
    try {
      const res = await scheduleSyncService.runSyncAudit(locations, trucks);
      setReport(res);
      setSecondsAgo(0);
    } catch (e) {
      console.debug('[LocationSyncStatusPill] Sync check notice:', e);
    } finally {
      setIsLoading(false);
    }
  }, [locations, trucks]);

  useEffect(() => {
    runAudit();
  }, [runAudit, bookingRequests.length]);

  // Relative seconds counter
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsAgo(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const isOptimal = report ? report.discrepancyCount === 0 : true;
  const syncPct = report ? report.syncPercentage : 100;
  const totalBookings = report ? report.totalApprovedBookings : 0;
  const syncedCount = report ? report.syncedCount : 0;

  return (
    <button
      type="button"
      onClick={onOpenModal}
      className={`group relative inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold transition-all shadow-xs cursor-pointer ${
        isLoading
          ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          : isOptimal
          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
      } ${className}`}
      title="Click to view live database & map sync diagnostics"
    >
      {/* Live pulse dot */}
      <span className="relative flex h-2.5 w-2.5">
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
            isLoading
              ? 'bg-blue-400'
              : isOptimal
              ? 'bg-emerald-400'
              : 'bg-amber-400'
          }`}
        />
        <span
          className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
            isLoading
              ? 'bg-blue-500'
              : isOptimal
              ? 'bg-emerald-500'
              : 'bg-amber-500'
          }`}
        />
      </span>

      <span className="flex items-center gap-1.5">
        <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
        <span>
          Sync Status: {isLoading ? 'Scanning...' : isOptimal ? `${syncPct}% Live` : `${report?.discrepancyCount} Pending Sync`}
        </span>
        {totalBookings > 0 && !isLoading && (
          <span className="text-[10px] opacity-75 font-normal">
            ({syncedCount}/{totalBookings})
          </span>
        )}
      </span>

      <span className="hidden sm:inline text-[10px] font-normal text-slate-400 dark:text-slate-500 pl-1 border-l border-current/20">
        {secondsAgo < 5 ? 'Just now' : `${secondsAgo}s ago`}
      </span>
    </button>
  );
}

interface LocationSyncStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  locations: Location[];
  trucks?: TruckType[];
  bookingRequests?: BookingRequest[];
}

export function LocationSyncStatusModal({
  isOpen,
  onClose,
  locations,
  trucks = [],
  bookingRequests = []
}: LocationSyncStatusModalProps) {
  const [report, setReport] = useState<SyncAuditReport | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(true);
  const [isRepairing, setIsRepairing] = useState<boolean>(false);
  const [repairSuccessMessage, setRepairSuccessMessage] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'desynced' | 'synced'>('all');
  const [secondsAgo, setSecondsAgo] = useState<number>(0);

  const fetchAudit = useCallback(async () => {
    setIsScanning(true);
    try {
      const res = await scheduleSyncService.runSyncAudit(locations, trucks);
      setReport(res);
      setSecondsAgo(0);
    } catch (e) {
      console.debug('[LocationSyncStatusModal] Audit failed:', e);
    } finally {
      setIsScanning(false);
    }
  }, [locations, trucks]);

  useEffect(() => {
    if (isOpen) {
      fetchAudit();
    }
  }, [isOpen, fetchAudit]);

  // Relative clock for modal header
  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => {
      setSecondsAgo(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  // 1-Click Force Re-Sync & Repair
  const handleForceRepair = async () => {
    if (!report) return;
    setIsRepairing(true);
    setRepairSuccessMessage(null);

    try {
      const desynced = report.items.filter(i => !i.isSynced);
      const res = await scheduleSyncService.repairAndReconcileSchedules(desynced);
      
      if (res.success) {
        audioChime.playApprovalChime();
        setRepairSuccessMessage(res.message);
        // Refresh audit after repair
        await fetchAudit();
      }
    } catch (err: any) {
      console.error('[LocationSyncStatusModal] Repair error:', err);
    } finally {
      setIsRepairing(false);
    }
  };

  const filteredItems = useMemo(() => {
    if (!report) return [];
    if (filterMode === 'desynced') return report.items.filter(i => !i.isSynced);
    if (filterMode === 'synced') return report.items.filter(i => i.isSynced);
    return report.items;
  }, [report, filterMode]);

  if (!isOpen) return null;

  const isOptimal = report ? report.discrepancyCount === 0 : true;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 dark:bg-amber-400/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Database & Map Sync Diagnostics
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                  Real-time Cross-Ref
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Verifying that approved spot bookings in <code className="font-mono text-[11px] bg-slate-200 dark:bg-slate-800 px-1 py-0.5 rounded">booking_requests</code> immediately render on the live map.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchAudit}
              disabled={isScanning}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Refresh diagnostic scan"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin text-indigo-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                Approved Bookings
              </span>
              <div className="flex items-center gap-1.5">
                <Database className="w-4 h-4 text-indigo-500" />
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {report?.totalApprovedBookings ?? 0}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                Live Map Markers
              </span>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-500" />
                <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  {report?.activeMapMarkersCount ?? 0}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                Sync Health
              </span>
              <div className="flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-amber-500" />
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {report?.syncPercentage ?? 100}%
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                Last Heartbeat Ping
              </span>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  {secondsAgo < 5 ? 'Just now' : `${secondsAgo}s ago`}
                </span>
              </div>
            </div>
          </div>

          {/* Success Banner */}
          {repairSuccessMessage && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3 text-sm animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                <span className="font-semibold">{repairSuccessMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setRepairSuccessMessage(null)}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-950 underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Table Toolbar & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  filterMode === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                All Records ({report?.items.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('desynced')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  filterMode === 'desynced'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Needs Sync ({report?.discrepancyCount ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('synced')}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  filterMode === 'synced'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Fully Synced ({report?.syncedCount ?? 0})
              </button>
            </div>

            {/* Force Re-Sync Button */}
            <button
              type="button"
              onClick={handleForceRepair}
              disabled={isRepairing || isScanning}
              className="px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRepairing ? 'animate-spin' : ''}`} />
              <span>{isRepairing ? 'Reconciling Map Records...' : 'Force Re-Sync & Repair All'}</span>
            </button>
          </div>

          {/* Audit Items Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/40">
            {filteredItems.length === 0 ? (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400">
                <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                <p className="font-bold text-sm text-slate-800 dark:text-slate-200">No discrepancies detected</p>
                <p className="text-xs mt-0.5">All approved booking requests have active matching map schedule entries.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-700">
                      <th className="py-3 px-4">Property Location</th>
                      <th className="py-3 px-4">Food Truck</th>
                      <th className="py-3 px-4">Date & Time</th>
                      <th className="py-3 px-4">Stall #</th>
                      <th className="py-3 px-4">Map Visibility</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                    {filteredItems.map((item) => (
                      <tr 
                        key={item.bookingId} 
                        className="hover:bg-slate-100/50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="truncate max-w-[160px]">{item.locationName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-semibold">
                            <Truck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span className="truncate max-w-[150px]">{item.truckName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                          <div className="flex flex-col text-[11px]">
                            <span className="font-bold text-slate-800 dark:text-slate-200">{item.targetDate}</span>
                            <span className="text-[10px] text-slate-500">{item.targetTimeSlot || 'Lunch Shift'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {item.parkingLocationNumber ? (
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black border border-indigo-200 dark:border-indigo-800 text-[10px]">
                              Stall #{item.parkingLocationNumber}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">General</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {item.mapMarkerReady ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Active on Map
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold text-[11px]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Pending Pin
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {item.isSynced ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-black text-[10px] border border-emerald-300 dark:border-emerald-800">
                              Synced
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-black text-[10px] border border-amber-300 dark:border-amber-800">
                              Reconcile
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Auto-polling Firestore changes every snapshot cycle.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Close Diagnostics
          </button>
        </div>
      </div>
    </div>
  );
}
