import React, { useState, useEffect } from 'react';
import { 
  Bug, AlertTriangle, ShieldAlert, CheckCircle2, RefreshCw, Filter, 
  Search, X, User, ArrowRight, Server, Terminal, Play, Clipboard, 
  Settings, Check, Eye, Trash2, Info, ChevronRight, Activity, Users, FileText
} from 'lucide-react';
import { bugService, BugLog } from '../../services/bugService';
import { UserProfile } from '../../types';
import { useAuth } from '../../firebase';

// Helper to determine severity badges styling
const getSeverityStyle = (severity: BugLog['severity']) => {
  switch (severity) {
    case 'P1_BLOCKER':
      return 'bg-rose-50 text-rose-700 border-rose-200 ring-rose-500/30';
    case 'P2_CRITICAL':
      return 'bg-amber-50 text-amber-700 border-amber-200 ring-amber-500/30';
    case 'P3_MINOR':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 ring-indigo-500/30';
    case 'P4_ENHANCEMENT':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-500/30';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-200';
  }
};

const getStatusStyle = (status: BugLog['status']) => {
  switch (status) {
    case 'OPEN':
      return 'bg-rose-100 text-rose-800';
    case 'INVESTIGATING':
      return 'bg-amber-100 text-amber-800';
    case 'IN_PROGRESS':
      return 'bg-indigo-100 text-indigo-800';
    case 'RESOLVED':
      return 'bg-emerald-100 text-emerald-800';
    case 'ARCHIVED':
      return 'bg-slate-100 text-slate-800';
    default:
      return 'bg-slate-100 text-slate-800';
  }
};

export function AdminBugTracker() {
  const { currentUser, userProfile } = useAuth();
  
  // Data State
  const [bugLogs, setBugLogs] = useState<BugLog[]>([]);
  const [developers, setDevelopers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('ALL');
  const [selectedSource, setSelectedSource] = useState<string>('ALL');
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL_UNRESOLVED');

  // Inspection Drawer
  const [activeBug, setActiveBug] = useState<BugLog | null>(null);
  const [adminNotesInput, setAdminNotesInput] = useState('');
  const [updatingNotes, setUpdatingNotes] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);

  // Clipboard Feedback State
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    loadBugTrackerData();
  }, []);

  const loadBugTrackerData = async () => {
    try {
      setLoading(true);
      const [allBugs, allDevs] = await Promise.all([
        bugService.getAllBugLogs(),
        bugService.getPotentialDevelopers()
      ]);

      setDevelopers(allDevs);

      // Hydrate empty Firestore ledger with standard, realistic enterprise logs so the operator can test features instantly
      if (allBugs.length === 0) {
        const seedLogs: Partial<BugLog>[] = [
          {
            source_type: 'AUTOMATED_EXCEPTION',
            severity: 'P1_BLOCKER',
            status: 'OPEN',
            page_url: '/api/catering/invoice/pdf',
            error_message: 'Invoice PDF compiler failed: Timeout exceeding 15000ms at BrowserInstance.launch()',
            stack_trace: 'Error: Connection timeout\n  at Timeout._onTimeout (/app/dist/server.cjs:24819:12)\n  at listOnTimeout (node:internal/timers:569:17)\n  at process.processTimers (node:internal/timers:512:7)',
            device_metadata: {
              userAgent: 'Mozilla/5.0 (Server-Side Cloud Run)',
              os: 'Linux Debian x86_64',
              browser: 'Headless Chrome / Puppeteer Compiler',
              ip: '10.244.3.45'
            },
            admin_notes: 'Checking browser sandbox configuration on Cloud Run instance structure.'
          },
          {
            source_type: 'USER_SUBMISSION',
            severity: 'P2_CRITICAL',
            status: 'INVESTIGATING',
            reporter_email: 'office-mixer-organizer@microsoft.com',
            reporter_role: 'client',
            page_url: '/portal?tab=payments',
            error_message: 'Cannot process online credit card deposit. Page freezes after checking out through payment links.',
            reproduction_steps: '1. Click accepted quote proposal\n2. Open payment invoice portal\n3. Input test sandbox card details\n4. Confirm transaction -> screen hangs loading spinner.',
            device_metadata: {
              userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              os: 'Windows 11',
              browser: 'Microsoft Edge 115.0',
              screen_dimensions: '1920x1080'
            },
            admin_notes: 'Square checkout redirection script needs verified sandbox webhook simulation logs.'
          },
          {
            source_type: 'AUTOMATED_EXCEPTION',
            severity: 'P3_MINOR',
            status: 'OPEN',
            page_url: '/api/owner/square/locations',
            error_message: 'CORS Preflight Blocked: Origin \'http://localhost:3000\' did not pass Access-Control-Allow-Origin parameters',
            stack_trace: 'TypeError: Failed to fetch\n  at SquareLocationsService.fetch (/app/src/components/owner/OwnerSquareIntegrationTab.tsx:184:22)\n  at onClick (/app/src/components/owner/OwnerSquareIntegrationTab.tsx:342:12)',
            device_metadata: {
              userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
              os: 'macOS Sonoma',
              browser: 'Google Chrome 118.0',
              screen_dimensions: '1440x900'
            }
          },
          {
            source_type: 'USER_SUBMISSION',
            severity: 'P4_ENHANCEMENT',
            status: 'RESOLVED',
            reporter_email: 'bellevue_burgers@seattle.org',
            reporter_role: 'truck_owner',
            page_url: '/portal?tab=trucks',
            error_message: 'Need additional social media options for TikTok and YouTube embed links.',
            reproduction_steps: 'Under My Food Trucks -> Edit Profile, we only support Instagram and Facebook.',
            device_metadata: {
              userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X)',
              os: 'iOS 16.5',
              browser: 'Safari Mobile 16.0',
              screen_dimensions: '390x844'
            },
            admin_notes: 'Added social media parameters inside schema v1.2'
          }
        ];

        // Seed them into firestore in sequential calls
        for (const log of seedLogs) {
          await bugService.addBugLog(log);
        }

        const freshBugs = await bugService.getAllBugLogs();
        setBugLogs(freshBugs);
      } else {
        setBugLogs(allBugs);
      }
    } catch (err) {
      console.error('Failed to load telemetry bug data:', err);
      showFeedback('error', 'Error synchronizing telemetry logs.');
    } finally {
      setLoading(false);
    }
  };

  const handleSyncData = async () => {
    setSyncing(true);
    try {
      const freshBugs = await bugService.getAllBugLogs();
      setBugLogs(freshBugs);
      showFeedback('success', 'Real-time telemetry feeds synced with database.');
    } catch (err) {
      showFeedback('error', 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleStatusChange = async (bugId: string, newStatus: BugLog['status']) => {
    setUpdatingStatus(bugId);
    try {
      await bugService.updateBugLog(bugId, { status: newStatus });
      setBugLogs(prev => prev.map(bug => bug.id === bugId ? { ...bug, status: newStatus, updated_at: Date.now() } : bug));
      
      if (activeBug && activeBug.id === bugId) {
        setActiveBug(prev => prev ? { ...prev, status: newStatus, updated_at: Date.now() } : null);
      }
      showFeedback('success', `Log status changed to ${newStatus}`);
    } catch (err) {
      showFeedback('error', 'Failed to update resolution state.');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleDeveloperAssign = async (bugId: string, developerId: string) => {
    try {
      const selectedDev = developers.find(d => d.uid === developerId);
      const devName = selectedDev ? selectedDev.name : null;
      const devId = selectedDev ? selectedDev.uid : null;

      await bugService.updateBugLog(bugId, { 
        assigned_developer_id: devId,
        assigned_developer_name: devName
      });

      setBugLogs(prev => prev.map(bug => bug.id === bugId ? { 
        ...bug, 
        assigned_developer_id: devId,
        assigned_developer_name: devName,
        updated_at: Date.now() 
      } : bug));

      if (activeBug && activeBug.id === bugId) {
        setActiveBug(prev => prev ? { 
          ...prev, 
          assigned_developer_id: devId,
          assigned_developer_name: devName,
          updated_at: Date.now() 
        } : null);
      }

      showFeedback('success', devName ? `Assigned to developer: ${devName}` : 'Cleared developer assignment.');
    } catch (err) {
      showFeedback('error', 'Failed to update developer assignment.');
    }
  };

  const handleSaveAdminNotes = async () => {
    if (!activeBug) return;
    setUpdatingNotes(true);
    try {
      await bugService.updateBugLog(activeBug.id, { admin_notes: adminNotesInput.trim() });
      setBugLogs(prev => prev.map(bug => bug.id === activeBug.id ? { ...bug, admin_notes: adminNotesInput.trim(), updated_at: Date.now() } : bug));
      setActiveBug(prev => prev ? { ...prev, admin_notes: adminNotesInput.trim(), updated_at: Date.now() } : null);
      showFeedback('success', 'Admin investigator notes compiled successfully.');
    } catch (err) {
      showFeedback('error', 'Failed to save admin notes.');
    } finally {
      setUpdatingNotes(false);
    }
  };

  const handleSimulateException = async () => {
    try {
      const simulatedExceptions = [
        {
          source_type: 'AUTOMATED_EXCEPTION' as const,
          severity: 'P1_BLOCKER' as const,
          status: 'OPEN' as const,
          page_url: '/api/owner/square/push-invoice',
          error_message: '504 GATEWAY_TIMEOUT: Square webhook response timed out after 10000ms',
          stack_trace: 'Error: Gateway Timeout\n  at SquareGateway.pushInvoice (/server/squareGateway.ts:182:14)\n  at process.processTicksAndRejections (node:internal/process/task_queues:95:5)\n  at async /server.ts:401:12',
          device_metadata: {
            userAgent: 'Mozilla/5.0 (Server-side Event Bus)',
            os: 'Docker Node Container Debian x64',
            browser: 'Express Gateway Service API',
            ip: '10.124.0.98'
          },
          admin_notes: 'System automatically flagged this exception in the live loop.'
        },
        {
          source_type: 'AUTOMATED_EXCEPTION' as const,
          severity: 'P2_CRITICAL' as const,
          status: 'OPEN' as const,
          page_url: '/src/services/truckService.ts',
          error_message: 'FirebaseError: [code=permission-denied]: Missing or insufficient permissions to write document',
          stack_trace: 'FirebaseError: Missing or insufficient permissions\n  at FirestoreClient.write (/node_modules/@firebase/firestore/dist/index.esm.js:1924:11)\n  at truckService.updateTruck (/src/services/truckService.ts:48:10)',
          device_metadata: {
            userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0',
            os: 'macOS Sonoma',
            browser: 'Google Chrome Desktop',
            screen_dimensions: '1680x1050',
            ip: '74.120.45.191'
          }
        },
        {
          source_type: 'USER_SUBMISSION' as const,
          severity: 'P3_MINOR' as const,
          status: 'OPEN' as const,
          reporter_email: 'bellevue_foodie_events@gmail.com',
          reporter_role: 'client',
          page_url: '/client/catering/proposal',
          error_message: 'Chef notes not reflecting correctly when selecting multi-choice food truck menu options.',
          reproduction_steps: '1. Select Redmond Town Center Hub\n2. Open Catering Client Portal\n3. Click into Pacific Rim custom menu option\n4. Chef notes paragraph is missing some text alignment.',
          device_metadata: {
            userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)',
            os: 'iPadOS 17.0',
            browser: 'Safari Mobile Desktop mode',
            screen_dimensions: '810x1080'
          }
        }
      ];

      const chosen = simulatedExceptions[Math.floor(Math.random() * simulatedExceptions.length)];
      const id = await bugService.addBugLog(chosen);

      const freshBugs = await bugService.getAllBugLogs();
      setBugLogs(freshBugs);
      
      const newBug = freshBugs.find(b => b.id === id);
      if (newBug) {
        setActiveBug(newBug);
        setAdminNotesInput(newBug.admin_notes || '');
      }

      showFeedback('success', `Simulated Exception Injected Successfully: "${chosen.error_message.slice(0, 40)}..."`);
    } catch (err: any) {
      showFeedback('error', 'Failed to simulate test exception.');
    }
  };

  const handleCopyStackTrace = (stack: string) => {
    navigator.clipboard.writeText(stack);
    setCopiedId('stack');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Filter Algorithm
  const filteredBugs = bugLogs.filter(bug => {
    // 1. Text Search query filter
    const matchesSearch = searchQuery.trim() === '' || 
      bug.error_message.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bug.page_url.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (bug.reporter_email && bug.reporter_email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (bug.assigned_developer_name && bug.assigned_developer_name.toLowerCase().includes(searchQuery.toLowerCase()));

    // 2. Severity Filter
    const matchesSeverity = selectedSeverity === 'ALL' || bug.severity === selectedSeverity;

    // 3. Source Type Filter
    const matchesSource = selectedSource === 'ALL' || bug.source_type === selectedSource;

    // 4. Submitter Role Filter
    const matchesRole = selectedRole === 'ALL' || bug.reporter_role === selectedRole;

    // 5. Status Filter
    let matchesStatus = true;
    if (selectedStatus === 'ALL_UNRESOLVED') {
      matchesStatus = bug.status !== 'RESOLVED' && bug.status !== 'ARCHIVED';
    } else if (selectedStatus !== 'ALL') {
      matchesStatus = bug.status === selectedStatus;
    }

    return matchesSearch && matchesSeverity && matchesSource && matchesRole && matchesStatus;
  });

  // Telemetry Calculations
  const totalBugs = bugLogs.length;
  const unresolvedBugs = bugLogs.filter(b => b.status !== 'RESOLVED' && b.status !== 'ARCHIVED').length;
  const p1BlockerCount = bugLogs.filter(b => b.severity === 'P1_BLOCKER' && b.status !== 'RESOLVED').length;
  const p2CriticalCount = bugLogs.filter(b => b.severity === 'P2_CRITICAL' && b.status !== 'RESOLVED').length;
  const resolvedCount = bugLogs.filter(b => b.status === 'RESOLVED').length;
  const resolutionPercentage = totalBugs > 0 ? Math.round((resolvedCount / totalBugs) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* Platform Level Metrics Banner */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-5 shadow-xs relative overflow-hidden">
          <div className="absolute right-3 top-3 w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center border border-slate-700">
            <Activity className="h-6 w-6 text-indigo-400" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Active Backlog</span>
          <div className="text-3xl font-extrabold mt-1">{unresolvedBugs} / {totalBugs}</div>
          <p className="text-[11px] text-slate-400 mt-1">Unresolved platform exceptions</p>
        </div>

        <div className="bg-rose-950 border border-rose-900/60 rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="absolute right-3 top-3 w-12 h-12 rounded-xl bg-rose-900/40 flex items-center justify-center border border-rose-800/40">
            <ShieldAlert className="h-6 w-6 text-rose-400 animate-pulse" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300 block">P1 Blockers</span>
          <div className="text-3xl font-extrabold text-rose-200 mt-1">{p1BlockerCount}</div>
          <p className="text-[11px] text-rose-300/80 mt-1">Critical production barriers</p>
        </div>

        <div className="bg-amber-950 border border-amber-900/60 rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="absolute right-3 top-3 w-12 h-12 rounded-xl bg-amber-900/40 flex items-center justify-center border border-amber-800/40">
            <AlertTriangle className="h-6 w-6 text-amber-400" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">P2 Critical</span>
          <div className="text-3xl font-extrabold text-amber-200 mt-1">{p2CriticalCount}</div>
          <p className="text-[11px] text-amber-300/80 mt-1">Severe degraded features</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs relative overflow-hidden">
          <div className="absolute right-3 top-3 w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center border border-emerald-100">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Fix/Resolution Rate</span>
          <div className="text-3xl font-extrabold text-emerald-600 mt-1">{resolutionPercentage}%</div>
          <p className="text-[11px] text-slate-500 mt-1">{resolvedCount} exceptions resolved successfully</p>
        </div>
      </div>

      {/* Main Console Layout */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {/* Header Block */}
        <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50">
          <div>
            <div className="flex items-center gap-2">
              <Bug className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">Security Telemetry & System Exception Ledger</h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Live monitor tracing system failures, API timeouts, permissions breaches, and custom client issue tickets.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSimulateException}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
              title="Manually inject and test error handling loops"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Simulate Server Exception
            </button>
            <button
              onClick={handleSyncData}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync Ledger
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="p-4 border-b border-slate-200 bg-white grid grid-cols-1 lg:grid-cols-5 gap-3">
          {/* Query Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by log details..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Severity Select */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Severity</span>
            <select
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value)}
              className="bg-transparent text-xs text-slate-700 font-medium focus:outline-none w-full"
            >
              <option value="ALL">All Levels</option>
              <option value="P1_BLOCKER">P1 - Blocker</option>
              <option value="P2_CRITICAL">P2 - Critical</option>
              <option value="P3_MINOR">P3 - Minor</option>
              <option value="P4_ENHANCEMENT">P4 - Enhancement</option>
            </select>
          </div>

          {/* Source Select */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Source</span>
            <select
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="bg-transparent text-xs text-slate-700 font-medium focus:outline-none w-full"
            >
              <option value="ALL">All Sources</option>
              <option value="USER_SUBMISSION">User Submissions</option>
              <option value="AUTOMATED_EXCEPTION">System Exceptions</option>
            </select>
          </div>

          {/* Role Select */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Role</span>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="bg-transparent text-xs text-slate-700 font-medium focus:outline-none w-full"
            >
              <option value="ALL">All Roles</option>
              <option value="client">Clients</option>
              <option value="truck_owner">Truck Owners</option>
              <option value="location_admin">Location Admins</option>
              <option value="super_admin">Super Admins</option>
            </select>
          </div>

          {/* Status Select */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Status</span>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-transparent text-xs text-slate-700 font-medium focus:outline-none w-full"
            >
              <option value="ALL_UNRESOLVED">All Unresolved</option>
              <option value="ALL">All Logs</option>
              <option value="OPEN">Open</option>
              <option value="INVESTIGATING">Investigating</option>
              <option value="IN_PROGRESS">In-Progress</option>
              <option value="RESOLVED">Resolved</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>

        {/* Feedback Alert Box */}
        {feedback && (
          <div className={`m-4 p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-semibold ${
            feedback.type === 'success' 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}>
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4.5 w-4.5 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Bug Logs Grid */}
        {loading ? (
          <div className="p-12 text-center text-slate-500">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-indigo-600 mb-3" />
            <p className="text-xs font-semibold">Tuning telemetry signal...</p>
          </div>
        ) : filteredBugs.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <Check className="h-8 w-8 mx-auto text-emerald-500" />
            <p className="text-sm font-semibold text-slate-700">All Systems Operational</p>
            <p className="text-xs">No active telemetry logs match your filtered criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="p-4">Log Details / ID</th>
                  <th className="p-4">Severity</th>
                  <th className="p-4">Source</th>
                  <th className="p-4">Path / Target Link</th>
                  <th className="p-4">Resolution State</th>
                  <th className="p-4">Assigned Developer</th>
                  <th className="p-4 text-center">Diagnostics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBugs.map((bug) => {
                  const isBugActive = activeBug?.id === bug.id;
                  return (
                    <tr 
                      key={bug.id} 
                      className={`hover:bg-slate-50 transition-colors cursor-pointer ${isBugActive ? 'bg-indigo-50/40' : ''}`}
                      onClick={() => {
                        setActiveBug(bug);
                        setAdminNotesInput(bug.admin_notes || '');
                      }}
                    >
                      {/* ID & Details */}
                      <td className="p-4 max-w-sm">
                        <div className="flex items-start gap-2.5">
                          <div className={`p-1.5 rounded-lg border ${bug.source_type === 'AUTOMATED_EXCEPTION' ? 'bg-rose-50 text-rose-600 border-rose-100' : 'bg-indigo-50 text-indigo-600 border-indigo-100'}`}>
                            {bug.source_type === 'AUTOMATED_EXCEPTION' ? <Terminal className="h-4 w-4" /> : <User className="h-4 w-4" />}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 leading-tight truncate-3-lines" title={bug.error_message}>
                              {bug.error_message}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-1 font-mono">
                              <span>#{bug.id.slice(0, 8).toUpperCase()}</span>
                              <span>•</span>
                              <span>{new Date(bug.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                              {bug.reporter_email && (
                                <>
                                  <span>•</span>
                                  <span className="underline">{bug.reporter_email}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Severity */}
                      <td className="p-4 whitespace-nowrap">
                        <span className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${getSeverityStyle(bug.severity)}`}>
                          {bug.severity.replace('_', ' ')}
                        </span>
                      </td>

                      {/* Source */}
                      <td className="p-4 whitespace-nowrap font-medium text-slate-600">
                        {bug.source_type === 'AUTOMATED_EXCEPTION' ? (
                          <span className="flex items-center gap-1 text-rose-700">
                            <Server className="h-3 w-3" /> Runtime Error
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-indigo-700">
                            <User className="h-3 w-3" /> User Sub
                          </span>
                        )}
                      </td>

                      {/* Path / Target */}
                      <td className="p-4 max-w-xs font-mono text-slate-500 break-all truncate" title={bug.page_url}>
                        {bug.page_url || '/'}
                      </td>

                      {/* Status */}
                      <td className="p-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={bug.status}
                          disabled={updatingStatus === bug.id}
                          onChange={(e) => handleStatusChange(bug.id, e.target.value as BugLog['status'])}
                          className={`px-2 py-1 rounded text-[10px] font-bold border focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white ${getStatusStyle(bug.status)}`}
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="INVESTIGATING">INVESTIGATING</option>
                          <option value="IN_PROGRESS">IN-PROGRESS</option>
                          <option value="RESOLVED">RESOLVED</option>
                          <option value="ARCHIVED">ARCHIVED</option>
                        </select>
                      </td>

                      {/* Developer Dropdown */}
                      <td className="p-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={bug.assigned_developer_id || ''}
                          onChange={(e) => handleDeveloperAssign(bug.id, e.target.value)}
                          className="px-2.5 py-1 text-[11px] font-semibold border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-[140px]"
                        >
                          <option value="">Unassigned</option>
                          {developers.map(dev => (
                            <option key={dev.uid} value={dev.uid}>
                              {dev.name} ({dev.role === 'super_admin' ? 'Super' : 'Location'})
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* View Button */}
                      <td className="p-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          className="p-1 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-indigo-50 transition-colors inline-flex items-center gap-1 font-semibold"
                        >
                          <Eye className="h-4 w-4" /> Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side Slide-Out Inspection Drawer */}
      {activeBug && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-100">
          <div className="bg-white w-full max-w-2xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 border-l border-slate-200">
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bug className="h-5 w-5 text-indigo-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">Diagnostics & Telemetry Deep-Dive</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">BUG ID: #{activeBug.id.toUpperCase()}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveBug(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white border border-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Body (Scrollable) */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              
              {/* Severity & Status Row */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Severity Tier</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getSeverityStyle(activeBug.severity)}`}>
                    {activeBug.severity.replace('_', ' ')}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Current State</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getStatusStyle(activeBug.status)}`}>
                    {activeBug.status}
                  </span>
                </div>
              </div>

              {/* Error Message Details */}
              <div className="bg-rose-50/50 border border-rose-200/60 rounded-xl p-4 space-y-1.5">
                <h4 className="text-rose-900 font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-4.5 w-4.5 text-rose-600" />
                  Exception Message
                </h4>
                <p className="text-slate-800 font-mono text-[11px] leading-relaxed select-all">
                  {activeBug.error_message}
                </p>
              </div>

              {/* Page URL target */}
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Target Component/URL Route</span>
                <span className="font-mono text-[11px] text-slate-700 select-all font-semibold break-all">{activeBug.page_url || '/'}</span>
              </div>

              {/* Reproduction steps (if USER submission) */}
              {activeBug.source_type === 'USER_SUBMISSION' && (
                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Reproduction Steps</span>
                  <div className="bg-white border border-slate-200 rounded-xl p-4 text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {activeBug.reproduction_steps || 'No custom steps were submitted with this ticket.'}
                  </div>
                </div>
              )}

              {/* Stack Trace Exception (if AUTOMATED) */}
              {activeBug.stack_trace && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Terminal className="h-3.5 w-3.5 text-rose-500" />
                      Runtime Stack Trace Output
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyStackTrace(activeBug.stack_trace!)}
                      className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-1"
                    >
                      <Clipboard className="h-3 w-3" />
                      {copiedId === 'stack' ? 'Copied Stack' : 'Copy Stack Output'}
                    </button>
                  </div>
                  <pre className="bg-slate-900 text-rose-300 p-4 rounded-xl font-mono text-[10px] leading-relaxed overflow-x-auto whitespace-pre select-all max-h-60 border border-slate-800">
                    {activeBug.stack_trace}
                  </pre>
                </div>
              )}

              {/* Submitter & Environment Footprints */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-1.5 border-b border-slate-200 pb-1">
                    <User className="h-4 w-4 text-indigo-600" /> Submitter Identity
                  </h4>
                  <ul className="space-y-1.5 text-[11px] text-slate-600">
                    <li>
                      <strong className="font-medium text-slate-500">Email:</strong> {activeBug.reporter_email || 'System Automated Loop'}
                    </li>
                    <li>
                      <strong className="font-medium text-slate-500">Origin UID:</strong> <span className="font-mono text-[10px]">{activeBug.reporter_id || 'N/A'}</span>
                    </li>
                    <li>
                      <strong className="font-medium text-slate-500">Assigned Role:</strong> <span className="capitalize font-semibold">{activeBug.reporter_role || 'API System'}</span>
                    </li>
                  </ul>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-1.5 border-b border-slate-200 pb-1">
                    <Settings className="h-4 w-4 text-slate-600" /> Environment Signature
                  </h4>
                  <ul className="space-y-1.5 text-[11px] text-slate-600">
                    <li>
                      <strong className="font-medium text-slate-500">Operating OS:</strong> {activeBug.device_metadata?.os || 'Debian Virtualization'}
                    </li>
                    <li>
                      <strong className="font-medium text-slate-500">Browser/Engine:</strong> {activeBug.device_metadata?.browser || 'Server Instance Environment'}
                    </li>
                    <li>
                      <strong className="font-medium text-slate-500">Resolution dimensions:</strong> {activeBug.device_metadata?.screen_dimensions || 'N/A'}
                    </li>
                  </ul>
                </div>
              </div>

              {/* Admin Note Input */}
              <div className="space-y-2">
                <label htmlFor="admin-tracker-notes" className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Investigator Notes & Incident Update
                </label>
                <textarea
                  id="admin-tracker-notes"
                  value={adminNotesInput}
                  onChange={(e) => setAdminNotesInput(e.target.value)}
                  placeholder="Record your diagnostic analysis, fix status, or notes on root-cause verification..."
                  rows={3}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-xs text-slate-800 transition-all"
                />
                <button
                  type="button"
                  onClick={handleSaveAdminNotes}
                  disabled={updatingNotes}
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  {updatingNotes ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  Commit Notes & Trace Logs
                </button>
              </div>

            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleStatusChange(activeBug.id, 'RESOLVED')}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                Resolve Incident & Close
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange(activeBug.id, 'ARCHIVED')}
                className="flex-1 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="h-4 w-4" />
                Archive Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
