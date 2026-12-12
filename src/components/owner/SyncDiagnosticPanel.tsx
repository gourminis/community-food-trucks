import React, { useState, useEffect } from 'react';
import { 
  Activity, 
  Database, 
  Laptop, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  ArrowRight, 
  Zap, 
  ChevronDown, 
  ChevronUp, 
  ShieldCheck,
  AlertCircle,
  FileText,
  Sliders
} from 'lucide-react';
import { ReconcileResult } from '../../hooks/useFirestore';
import { Schedule } from '../../types';

interface SyncDiagnosticPanelProps {
  reconciliation: ReconcileResult<Schedule>;
  bookingsLastUpdated: number | null;
  lastMutationTimestamp: number;
  lastMutationAction?: string;
  remoteBookings: Schedule[];
  localSchedules: Schedule[];
  bookingsLoading: boolean;
  bookingsIsFallback: boolean;
  syncStatus: 'in_sync' | 'mismatch' | 'reconciling';
  syncDiagnosticInfo: string | null;
  onForceSync: () => void;
  onSimulateOutOfSync?: () => void;
}

export const SyncDiagnosticPanel: React.FC<SyncDiagnosticPanelProps> = ({
  reconciliation,
  bookingsLastUpdated,
  lastMutationTimestamp,
  lastMutationAction = 'none',
  remoteBookings,
  localSchedules,
  bookingsLoading,
  bookingsIsFallback,
  syncStatus,
  syncDiagnosticInfo,
  onForceSync,
  onSimulateOutOfSync
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [now, setNow] = useState<number>(Date.now());

  // Tick every second to keep relative time strings fresh
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTs = (ts: number | string | null | undefined): { dateStr: string; relativeStr: string } => {
    if (!ts) return { dateStr: 'Not recorded', relativeStr: '—' };
    const num = typeof ts === 'string' ? Date.parse(ts) : ts;
    if (isNaN(num) || num <= 0) return { dateStr: 'Invalid / Empty', relativeStr: '—' };

    const date = new Date(num);
    const dateStr = date.toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit',
      fractionalSecondDigits: 3 
    });
    
    const diffSec = Math.floor((now - num) / 1000);
    let relativeStr = '';
    if (diffSec < 2) relativeStr = 'just now';
    else if (diffSec < 60) relativeStr = `${diffSec}s ago`;
    else if (diffSec < 3600) relativeStr = `${Math.floor(diffSec / 60)}m ago`;
    else relativeStr = `${Math.floor(diffSec / 3600)}h ago`;

    return { dateStr, relativeStr };
  };

  const serverSnapTs = formatTs(bookingsLastUpdated);
  const serverDocTs = formatTs(reconciliation.latestServerTimestamp);
  const localMutationTs = formatTs(lastMutationTimestamp);
  const localDocTs = formatTs(reconciliation.latestLocalTimestamp);

  const { isStale, timeDifferenceMs, reason, staleDocIds, missingInLocal, missingOnServer, fieldMismatches } = reconciliation;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden transition-all duration-200">
      {/* HEADER BAR */}
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        className="px-4 py-3 bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200 cursor-pointer flex items-center justify-between gap-3 hover:bg-slate-100/80 transition-colors select-none"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className={`p-1.5 rounded-lg ${isStale ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Firestore Reconciliation Diagnostic Panel
              </span>
              {/* REAL-TIME RECONCILIATION BADGE */}
              {isStale ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                  <AlertTriangle className="h-3 w-3 text-amber-600" />
                  <span>Out-of-Sync Detected (isStale = true)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <CheckCircle className="h-3 w-3 text-emerald-600" />
                  <span>In Sync (isStale = false)</span>
                </span>
              )}

              {syncStatus === 'reconciling' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-100 text-blue-800 border border-blue-200 animate-spin">
                  <RefreshCw className="h-3 w-3 text-blue-600" />
                  <span>Reconciling...</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Live delta: <span className="font-mono font-medium text-slate-700">{timeDifferenceMs > 0 ? `+${timeDifferenceMs}ms (server ahead)` : `${timeDifferenceMs}ms`}</span>
              {' • '}
              Cloud: <span className="font-mono text-slate-700">{serverSnapTs.dateStr}</span> ({serverSnapTs.relativeStr})
              {' • '}
              Local: <span className="font-mono text-slate-700">{localMutationTs.dateStr}</span> ({localMutationTs.relativeStr})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onForceSync();
            }}
            title="Trigger immediate cloud re-fetch"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-2xs transition-colors"
          >
            <RefreshCw className={`h-3 w-3 ${syncStatus === 'reconciling' ? 'animate-spin text-indigo-600' : 'text-slate-500'}`} />
            <span>Sync</span>
          </button>

          <button 
            type="button"
            className="text-slate-400 hover:text-slate-600 p-1"
            aria-label="Toggle panel"
          >
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* EXPANDABLE BODY */}
      {isExpanded && (
        <div className="p-4 space-y-4 text-xs">
          {/* COMPARISON CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* 1. FIRESTORE SNAPSHOT STATE */}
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
                    <span className="text-slate-500 font-sans">Snapshot Arrival:</span>
                    <span className="font-semibold text-slate-900" title={bookingsLastUpdated ? new Date(bookingsLastUpdated).toISOString() : ''}>
                      {serverSnapTs.dateStr}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Age:</span>
                    <span className="text-slate-700">{serverSnapTs.relativeStr}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Latest Server Doc ts:</span>
                    <span className="text-indigo-700 font-medium" title={reconciliation.latestServerTimestamp ? new Date(reconciliation.latestServerTimestamp).toISOString() : '0'}>
                      {serverDocTs.dateStr}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5">
                    <span className="text-slate-500 font-sans">Snapshot Document Count:</span>
                    <span className="font-bold text-slate-800">{remoteBookings.length} bookings</span>
                  </div>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
                <span>Collection: <code className="text-indigo-600">/bookings</code></span>
                <span>{bookingsLoading ? 'Streaming...' : 'Subscribed'}</span>
              </div>
            </div>

            {/* 2. LOCAL STATE */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Laptop className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Local Application State</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                    React In-Memory
                  </span>
                </div>

                <div className="space-y-1.5 font-mono text-[11px] text-slate-600">
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Last Local Mutation:</span>
                    <span className="font-semibold text-slate-900" title={lastMutationTimestamp ? new Date(lastMutationTimestamp).toISOString() : ''}>
                      {localMutationTs.dateStr}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Age:</span>
                    <span className="text-slate-700">{localMutationTs.relativeStr}</span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 border-b border-slate-200/60">
                    <span className="text-slate-500 font-sans">Latest Local Doc ts:</span>
                    <span className="text-emerald-700 font-medium" title={reconciliation.latestLocalTimestamp ? new Date(reconciliation.latestLocalTimestamp).toISOString() : '0'}>
                      {localDocTs.dateStr}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5">
                    <span className="text-slate-500 font-sans">Local Schedules Count:</span>
                    <span className="font-bold text-slate-800">{localSchedules.length} stops</span>
                  </div>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
                <span>Last Action: <code className="text-emerald-700 font-medium">{lastMutationAction}</code></span>
                <span>Component: TruckDashboard</span>
              </div>
            </div>

            {/* 3. RECONCILIATION DETECTOR STATUS */}
            <div className={`p-3 border rounded-lg flex flex-col justify-between ${
              isStale ? 'bg-amber-50/70 border-amber-200' : 'bg-emerald-50/70 border-emerald-200'
            }`}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Zap className={`h-3.5 w-3.5 ${isStale ? 'text-amber-600' : 'text-emerald-600'}`} />
                    <span>Reconciliation Verdict</span>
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
                    <span className="text-slate-500 font-sans">Delta (Server - Local):</span>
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
                <span className="text-slate-500">Sync Pipeline:</span>
                <span className={`font-semibold ${syncStatus === 'in_sync' ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {syncStatus.toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          {/* MISMATCH BREAKDOWN (IF ANY) */}
          {(staleDocIds.length > 0 || missingInLocal.length > 0 || missingOnServer.length > 0 || fieldMismatches.length > 0) && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                <span>Detected Discrepancies Triggering Re-fetch:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                {staleDocIds.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Stale Documents ({staleDocIds.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate" title={staleDocIds.join(', ')}>
                      {staleDocIds.join(', ')}
                    </div>
                  </div>
                )}
                {missingInLocal.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Missing In Local ({missingInLocal.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate" title={missingInLocal.join(', ')}>
                      {missingInLocal.join(', ')}
                    </div>
                  </div>
                )}
                {missingOnServer.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Missing On Server ({missingOnServer.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate" title={missingOnServer.join(', ')}>
                      {missingOnServer.join(', ')}
                    </div>
                  </div>
                )}
                {fieldMismatches.length > 0 && (
                  <div className="bg-white/80 p-2 rounded border border-amber-200">
                    <span className="font-medium text-amber-900 block">Field Mismatches ({fieldMismatches.length}):</span>
                    <div className="font-mono text-[10px] text-slate-700 truncate" title={fieldMismatches.map(f => `${f.id}.${f.field}`).join(', ')}>
                      {fieldMismatches.map(f => `${f.field}`).join(', ')}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SIMULATION & INTERACTIVE TEST ACTIONS */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-slate-500">
            <div className="flex items-center gap-1.5 text-[11px]">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>
                Reconciliation tolerance: <strong className="text-slate-700">250ms</strong>
                {' • '}
                Sync status message: <span className="font-mono text-slate-600">{syncDiagnosticInfo || 'Nominal'}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {onSimulateOutOfSync && (
                <button
                  type="button"
                  onClick={onSimulateOutOfSync}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded shadow-2xs transition-colors"
                  title="Simulate an artificial state mismatch to verify that the panel detects out-of-sync bookings and triggers self-healing"
                >
                  <Sliders className="h-3 w-3 text-amber-600" />
                  <span>Test Out-of-Sync Detector</span>
                </button>
              )}
              <button
                type="button"
                onClick={onForceSync}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded shadow-2xs transition-colors"
              >
                <RefreshCw className={`h-3 w-3 ${syncStatus === 'reconciling' ? 'animate-spin text-indigo-600' : 'text-indigo-600'}`} />
                <span>Re-fetch from Firestore</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
