import React, { useState, useEffect, useMemo } from 'react';
import { 
  ShieldCheck, 
  History, 
  Search, 
  Filter, 
  RefreshCw, 
  User, 
  KeyRound, 
  Laptop, 
  Smartphone, 
  Globe, 
  Clock, 
  Eye, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldAlert, 
  Sparkles,
  Lock,
  Layers,
  ChevronLeft,
  ChevronRight,
  Trash2,
  X
} from 'lucide-react';
import { loginHistoryService } from '../../services/loginHistoryService';
import { LoginHistoryEntry, UserRole } from '../../types';

interface RecentLoginHistoryTableProps {
  onSelectUser?: (uid: string) => void;
}

export function RecentLoginHistoryTable({ onSelectUser }: RecentLoginHistoryTableProps) {
  const [logins, setLogins] = useState<LoginHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('all');
  const [selectedMethod, setSelectedMethod] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [isPurging, setIsPurging] = useState(false);
  const [purgeFeedback, setPurgeFeedback] = useState<string | null>(null);
  const pageSize = 15;

  useEffect(() => {
    setLoading(true);
    const unsubscribe = loginHistoryService.subscribeToRecentLogins((data) => {
      setLogins(data);
      setLoading(false);
    }, 150);

    return () => unsubscribe();
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    const fresh = await loginHistoryService.getRecentLogins(150);
    setLogins(fresh);
    setLoading(false);
  };

  const handlePurgeHistory = async () => {
    if (!confirmPurge) {
      setConfirmPurge(true);
      setTimeout(() => setConfirmPurge(false), 6000);
      return;
    }

    setIsPurging(true);
    try {
      const deletedCount = await loginHistoryService.purgeAllLoginHistory();
      setLogins([]);
      setConfirmPurge(false);
      setPurgeFeedback(`Successfully purged ${deletedCount} login history audit records.`);
      setTimeout(() => setPurgeFeedback(null), 4000);
    } catch (err: any) {
      setPurgeFeedback(`Failed to purge records: ${err?.message || 'Permission denied'}`);
      setTimeout(() => setPurgeFeedback(null), 4000);
    } finally {
      setIsPurging(false);
    }
  };

  // Filtered dataset
  const filteredLogins = useMemo(() => {
    return logins.filter((entry) => {
      const q = searchTerm.toLowerCase().trim();
      const matchesSearch = !q || (
        entry.email?.toLowerCase().includes(q) ||
        entry.name?.toLowerCase().includes(q) ||
        entry.uid?.toLowerCase().includes(q) ||
        entry.browser?.toLowerCase().includes(q) ||
        entry.os?.toLowerCase().includes(q)
      );

      const matchesRole = selectedRole === 'all' || entry.role === selectedRole;
      const matchesMethod = selectedMethod === 'all' || entry.authMethod === selectedMethod;
      const matchesStatus = selectedStatus === 'all' || entry.status === selectedStatus;

      return matchesSearch && matchesRole && matchesMethod && matchesStatus;
    });
  }, [logins, searchTerm, selectedRole, selectedMethod, selectedStatus]);

  // Pagination
  const totalPages = Math.ceil(filteredLogins.length / pageSize) || 1;
  const paginatedLogins = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogins.slice(start, start + pageSize);
  }, [filteredLogins, currentPage, pageSize]);

  // Analytics Metrics
  const metrics = useMemo(() => {
    const total = logins.length;
    const superAdminCount = logins.filter(l => l.role === 'super_admin').length;
    const truckOwnerCount = logins.filter(l => l.role === 'truck_owner').length;
    const incognitoCount = logins.filter(l => l.isIncognito || l.status === 'incognito_purged').length;
    const googleCount = logins.filter(l => l.authMethod === 'google').length;
    const passwordCount = logins.filter(l => l.authMethod === 'email_password').length;

    return { total, superAdminCount, truckOwnerCount, incognitoCount, googleCount, passwordCount };
  }, [logins]);

  // CSV Export utility
  const exportToCSV = () => {
    if (filteredLogins.length === 0) return;
    const headers = ['Timestamp', 'Email', 'Name', 'Role', 'Auth Method', 'Status', 'Incognito', 'Browser', 'OS', 'UID'];
    const rows = filteredLogins.map(l => [
      formatFullTimestamp(l.timestamp),
      `"${l.email}"`,
      `"${l.name || ''}"`,
      l.role,
      l.authMethod,
      l.status,
      l.isIncognito ? 'Yes' : 'No',
      l.browser || '',
      l.os || '',
      l.uid
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `bellevue_login_audit_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatRelativeTime = (timestamp: any): string => {
    if (!timestamp) return 'Just now';
    const millis = timestamp.toMillis ? timestamp.toMillis() : (timestamp.seconds ? timestamp.seconds * 1000 : new Date(timestamp).getTime());
    const diffSeconds = Math.floor((Date.now() - millis) / 1000);

    if (diffSeconds < 60) return `${Math.max(1, diffSeconds)}s ago`;
    if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
    if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
    return `${Math.floor(diffSeconds / 86400)}d ago`;
  };

  const formatFullTimestamp = (timestamp: any): string => {
    if (!timestamp) return 'Unknown';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'super_admin':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
            <ShieldCheck className="w-3 h-3 text-purple-600 dark:text-purple-400" />
            Super Admin
          </span>
        );
      case 'location_admin':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <Globe className="w-3 h-3 text-blue-600 dark:text-blue-400" />
            Location Admin
          </span>
        );
      case 'truck_owner':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <Layers className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            Truck Owner
          </span>
        );
      case 'foodie':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            Foodie Explorer
          </span>
        );
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'success':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            Verified
          </span>
        );
      case 'incognito_purged':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800" title="Auto-signed out because unconfirmed session opened in incognito window">
            <Eye className="w-3 h-3 text-purple-500" />
            Incognito Purged
          </span>
        );
      case 'stale_purged':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800" title="Token older than 24 hours was invalidated">
            <AlertTriangle className="w-3 h-3 text-amber-500" />
            Stale Invalidation
          </span>
        );
      case 'failed':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <ShieldAlert className="w-3 h-3 text-rose-500" />
            Rejected
          </span>
        );
    }
  };

  const getAuthMethodIcon = (method: string) => {
    switch (method) {
      case 'google':
        return (
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 text-xs font-medium">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            Google
          </span>
        );
      case 'apple':
        return (
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 text-xs font-medium">
            <Lock className="w-3.5 h-3.5 text-slate-900 dark:text-white" />
            Apple ID
          </span>
        );
      case 'session_refresh':
        return (
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 text-xs font-medium">
            <RefreshCw className="w-3.5 h-3.5 text-indigo-500" />
            Token Refresh
          </span>
        );
      case 'email_password':
      default:
        return (
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 text-xs font-medium">
            <KeyRound className="w-3.5 h-3.5 text-amber-500" />
            Password
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                <History className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                Auth Audit Trail
              </span>
              <span className="text-xs text-slate-500 font-medium">Real-Time Security Feed</span>
            </div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight">
              Recent Login History & Session Logs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live telemetry tracking user sign-ins, OAuth authorizations, incognito sanitization events, and session refreshes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handlePurgeHistory}
              disabled={isPurging || logins.length === 0}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-40 ${
                confirmPurge
                  ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                  : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
              }`}
              title="Purge demo and recorded login audit logs"
            >
              <Trash2 className={`w-3.5 h-3.5 ${isPurging ? 'animate-spin' : ''}`} />
              {confirmPurge ? 'Click Again to Confirm Purge' : 'Purge History'}
            </button>

            {confirmPurge && (
              <button
                onClick={() => setConfirmPurge(false)}
                className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 rounded-xl text-xs"
                title="Cancel purge"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={exportToCSV}
              disabled={filteredLogins.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Export CSV
            </button>

            <button
              onClick={handleRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Purge Notification Banner */}
        {purgeFeedback && (
          <div className="mt-4 p-3 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{purgeFeedback}</span>
          </div>
        )}

        {/* Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Total Recorded</span>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
              {metrics.total}
            </div>
            <span className="text-[10px] text-slate-500">Live & seed history</span>
          </div>

          <div className="p-3 bg-purple-50/50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/60 rounded-xl">
            <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 uppercase tracking-wider block">Super Admin Logins</span>
            <div className="text-xl font-black text-purple-900 dark:text-purple-200 mt-0.5">
              {metrics.superAdminCount}
            </div>
            <span className="text-[10px] text-purple-600 dark:text-purple-400">Master role accesses</span>
          </div>

          <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl">
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider block">Food Truck Owners</span>
            <div className="text-xl font-black text-emerald-900 dark:text-emerald-200 mt-0.5">
              {metrics.truckOwnerCount}
            </div>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Vendor portal sessions</span>
          </div>

          <div className="p-3 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl">
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider block">Incognito / Stale Events</span>
            <div className="text-xl font-black text-amber-900 dark:text-amber-200 mt-0.5">
              {metrics.incognitoCount}
            </div>
            <span className="text-[10px] text-amber-600 dark:text-amber-400">Auto-sanitized sessions</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by email, name, UID, OS, or browser..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Role Filter */}
            <select
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="location_admin">Location Admin</option>
              <option value="truck_owner">Truck Owner</option>
              <option value="foodie">Foodie Consumer</option>
            </select>

            {/* Method Filter */}
            <select
              value={selectedMethod}
              onChange={(e) => {
                setSelectedMethod(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Methods</option>
              <option value="google">Google OAuth</option>
              <option value="email_password">Password</option>
              <option value="session_refresh">Token Refresh</option>
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Statuses</option>
              <option value="success">Verified Success</option>
              <option value="incognito_purged">Incognito Purged</option>
              <option value="stale_purged">Stale Purged</option>
              <option value="failed">Failed / Rejected</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="py-3.5 px-4">User Principal</th>
                <th className="py-3.5 px-4">Role Tier</th>
                <th className="py-3.5 px-4">Auth Method</th>
                <th className="py-3.5 px-4">Client Environment</th>
                <th className="py-3.5 px-4">Security Status</th>
                <th className="py-3.5 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {paginatedLogins.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <History className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                    <p className="font-semibold text-slate-600 dark:text-slate-300">No login events match your criteria</p>
                    <p className="text-[11px] mt-0.5">Try clearing your filters or searching a different keyword.</p>
                  </td>
                </tr>
              ) : (
                paginatedLogins.map((entry) => (
                  <tr 
                    key={entry.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors group"
                  >
                    {/* User */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
                          {entry.name ? entry.name.charAt(0).toUpperCase() : entry.email?.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                            <span>{entry.name || entry.email?.split('@')[0]}</span>
                            {entry.isIncognito && (
                              <span className="px-1.5 py-0.2 text-[9px] font-black uppercase tracking-wider bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 rounded border border-purple-200 dark:border-purple-800" title="Incognito Mode detected">
                                Private
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                            <span>{entry.email}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getRoleBadge(entry.role)}
                    </td>

                    {/* Auth Method */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getAuthMethodIcon(entry.authMethod)}
                    </td>

                    {/* Client Environment */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {entry.os === 'iOS' || entry.os === 'Android' ? (
                          <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <Laptop className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {entry.browser} on {entry.os}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getStatusBadge(entry.status)}
                    </td>

                    {/* Timestamp */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {formatRelativeTime(entry.timestamp)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatFullTimestamp(entry.timestamp)}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {filteredLogins.length > pageSize && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between text-xs text-slate-500">
            <div>
              Showing <span className="font-semibold text-slate-900 dark:text-white">{(currentPage - 1) * pageSize + 1}</span> to{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {Math.min(currentPage * pageSize, filteredLogins.length)}
              </span>{' '}
              of <span className="font-semibold text-slate-900 dark:text-white">{filteredLogins.length}</span> entries
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-bold text-slate-700 dark:text-slate-300">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
