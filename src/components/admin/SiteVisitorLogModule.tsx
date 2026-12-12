import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, MapPin, Activity, ShieldAlert, Download, RefreshCw, 
  Search, Eye, Monitor, Smartphone, Tablet, Bot, Globe, 
  ExternalLink, Clock, Compass, Layers, AlertTriangle, 
  CheckCircle2, X, Filter, BarChart3, Database, Trash2,
  DollarSign, Sparkles, HelpCircle, ChevronRight, Zap, Star
} from 'lucide-react';
import { VisitorSession, MapsApiUsageEvent } from '../../types';
import { visitorTrackingService } from '../../services/visitorTrackingService';
import { useAuth } from '../../firebase';
import { VisitorDiagnosticsPanel } from './VisitorDiagnosticsPanel';
import { TrafficGeoAnalyticsModule } from './TrafficGeoAnalyticsModule';

interface SiteVisitorLogModuleProps {
  onShowNotification?: (type: 'success' | 'error', message: string) => void;
}

export function SiteVisitorLogModule({ onShowNotification }: SiteVisitorLogModuleProps) {
  const { currentUser } = useAuth();
  const currentSessionId = visitorTrackingService.getCurrentSessionId();
  const [sessions, setSessions] = useState<VisitorSession[]>([]);
  const [mapsEvents, setMapsEvents] = useState<MapsApiUsageEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'sessions' | 'diagnostics' | 'maps_audit' | 'traffic_geo' | 'bots'>('sessions');

  // Search and Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [botFilter, setBotFilter] = useState<'all' | 'human_only' | 'bot_only'>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'desktop' | 'mobile' | 'tablet' | 'bot'>('all');
  const [mapsCallFilter, setMapsCallFilter] = useState<boolean>(false);

  // Selected session for telemetry drawer
  const [selectedSession, setSelectedSession] = useState<VisitorSession | null>(null);

  // Local notification fallback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [purging, setPurging] = useState(false);

  useEffect(() => {
    loadAllLogs();

    // Listen to live Maps API calls in real-time
    const handleLiveMapsCall = (e: any) => {
      if (e.detail) {
        setMapsEvents(prev => [e.detail as MapsApiUsageEvent, ...prev.slice(0, 199)]);
      }
    };

    window.addEventListener('bft_maps_api_called', handleLiveMapsCall);
    return () => {
      window.removeEventListener('bft_maps_api_called', handleLiveMapsCall);
    };
  }, []);

  const showNotify = (type: 'success' | 'error', message: string) => {
    if (onShowNotification) {
      onShowNotification(type, message);
    } else {
      setFeedback({ type, message });
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const loadAllLogs = async () => {
    setLoading(true);
    try {
      const [fetchedSessions, fetchedMapsEvents] = await Promise.all([
        visitorTrackingService.getAllSessions(150),
        visitorTrackingService.getMapsApiEvents(200)
      ]);
      setSessions(fetchedSessions);
      setMapsEvents(fetchedMapsEvents);
    } catch (err: any) {
      console.error('Error loading visitor logs:', err);
      showNotify('error', `Failed to load logs: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePurgeOldLogs = async () => {
    setPurging(true);
    try {
      const res = await visitorTrackingService.purgeOldSessions(30);
      showNotify('success', `Purged ${res.deletedSessions} old sessions and ${res.deletedEvents} API events older than 30 days.`);
      await loadAllLogs();
    } catch (err: any) {
      showNotify('error', `Purge error: ${err.message}`);
    } finally {
      setPurging(false);
    }
  };

  // CSV Export Utility
  const handleExportCsv = () => {
    try {
      const headers = [
        'Session ID',
        'Visitor Token',
        'First Seen (ISO)',
        'Last Active (ISO)',
        'IP Address',
        'City',
        'Region',
        'Country',
        'Device Type',
        'Browser',
        'OS',
        'Screen Resolution',
        'Landing Page',
        'Current Page',
        'Page Views Count',
        'Referrer',
        'Maps API Calls',
        'Is Bot',
        'Bot Score',
        'Bot Reason',
        'Dwell Time (sec)',
        'User Email',
        'User Role'
      ];

      const rows = sessions.map(s => [
        `"${s.sessionId || s.id}"`,
        `"${s.visitorToken || ''}"`,
        `"${new Date(s.firstSeenAt).toISOString()}"`,
        `"${new Date(s.lastActiveAt).toISOString()}"`,
        `"${s.location?.ip || 'Hidden'}"`,
        `"${s.location?.city || ''}"`,
        `"${s.location?.region || ''}"`,
        `"${s.location?.country || ''}"`,
        `"${s.device?.deviceType || ''}"`,
        `"${s.device?.browser || ''}"`,
        `"${s.device?.os || ''}"`,
        `"${s.device?.screenResolution || ''}"`,
        `"${s.landingPage || ''}"`,
        `"${s.currentPage || ''}"`,
        s.pageViewCount || s.pageViews?.length || 1,
        `"${s.referrer || 'Direct'}"`,
        s.mapsApiCallCount || 0,
        s.isBot ? 'TRUE' : 'FALSE',
        s.botScore || 0,
        `"${(s.botFlags || []).join('; ')}"`,
        s.totalDwellTimeSeconds || 0,
        `"${s.userEmail || ''}"`,
        `"${s.userRole || 'guest'}"`
      ]);

      const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `bft_visitor_traffic_log_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showNotify('success', 'Visitor telemetry CSV log downloaded successfully.');
    } catch (err: any) {
      showNotify('error', `Failed to export CSV: ${err.message}`);
    }
  };

  // KPI Calculations
  const fifteenMinutesAgo = Date.now() - (15 * 60 * 1000);
  const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);

  const activeVisitorsNow = useMemo(() => {
    return sessions.filter(s => s.lastActiveAt >= fifteenMinutesAgo).length;
  }, [sessions, fifteenMinutesAgo]);

  const visitors24h = useMemo(() => {
    return sessions.filter(s => s.lastActiveAt >= twentyFourHoursAgo).length;
  }, [sessions, twentyFourHoursAgo]);

  const totalMapsApiCalls = useMemo(() => {
    return sessions.reduce((sum, s) => sum + (s.mapsApiCallCount || 0), 0);
  }, [sessions]);

  const botCount = useMemo(() => sessions.filter(s => s.isBot).length, [sessions]);
  const humanCount = useMemo(() => sessions.filter(s => !s.isBot).length, [sessions]);
  const botPercentage = sessions.length > 0 ? Math.round((botCount / sessions.length) * 100) : 0;

  // Estimated Google Maps Cost ($7 per 1,000 Dynamic Maps loads)
  const estimatedMapsCost = (totalMapsApiCalls * 0.007).toFixed(2);

  // Filtered Sessions
  const filteredSessions = useMemo(() => {
    return sessions.filter(s => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        (s.sessionId && s.sessionId.toLowerCase().includes(q)) ||
        (s.location?.ip && s.location.ip.toLowerCase().includes(q)) ||
        (s.location?.city && s.location.city.toLowerCase().includes(q)) ||
        (s.location?.country && s.location.country.toLowerCase().includes(q)) ||
        (s.currentPage && s.currentPage.toLowerCase().includes(q)) ||
        (s.landingPage && s.landingPage.toLowerCase().includes(q)) ||
        (s.referrer && s.referrer.toLowerCase().includes(q)) ||
        (s.userEmail && s.userEmail.toLowerCase().includes(q)) ||
        (s.device?.browser && s.device.browser.toLowerCase().includes(q)) ||
        (s.device?.os && s.device.os.toLowerCase().includes(q));

      let matchesBot = true;
      if (botFilter === 'human_only') matchesBot = !s.isBot;
      if (botFilter === 'bot_only') matchesBot = s.isBot;

      let matchesDevice = true;
      if (deviceFilter !== 'all') matchesDevice = s.device?.deviceType === deviceFilter;

      let matchesMaps = true;
      if (mapsCallFilter) matchesMaps = (s.mapsApiCallCount || 0) > 0;

      return matchesSearch && matchesBot && matchesDevice && matchesMaps;
    });
  }, [sessions, searchQuery, botFilter, deviceFilter, mapsCallFilter]);

  // Maps Invocations by Source Page Breakdown
  const mapsCallsBySource = useMemo(() => {
    const map: Record<string, number> = {};
    mapsEvents.forEach(evt => {
      const src = evt.sourcePage || '/';
      map[src] = (map[src] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [mapsEvents]);

  // Maps Invocations by Service
  const mapsCallsByService = useMemo(() => {
    const map: Record<string, number> = {};
    mapsEvents.forEach(evt => {
      const srv = evt.service || 'maps_js_sdk';
      map[srv] = (map[srv] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [mapsEvents]);

  // Top Cities Breakdown
  const topCities = useMemo(() => {
    const map: Record<string, number> = {};
    sessions.forEach(s => {
      if (s.location?.city) {
        const key = `${s.location.city}, ${s.location.region || s.location.country || ''}`;
        map[key] = (map[key] || 0) + 1;
      }
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [sessions]);

  // Top Landing Pages
  const topLandingPages = useMemo(() => {
    const map: Record<string, number> = {};
    sessions.forEach(s => {
      const p = s.landingPage || '/';
      map[p] = (map[p] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [sessions]);

  // Top Referrers
  const topReferrers = useMemo(() => {
    const map: Record<string, number> = {};
    sessions.forEach(s => {
      const ref = s.referrerDomain || (s.referrer ? 'External' : 'Direct / Bookmark');
      map[ref] = (map[ref] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [sessions]);

  return (
    <div className="space-y-6">
      {/* Alert Notifications */}
      {feedback && (
        <div className={`p-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between transition-all shadow-xs ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800' 
            : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800'
        }`}>
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* EXECUTIVE HEADER & ACTIONS */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 animate-pulse" />
                Live Telemetry &amp; API Monitor
              </span>
              <span className="text-xs font-bold text-slate-500">
                Non-blocking session logging
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Site Visitor Log &amp; Google Maps API Analytics
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl mt-1 leading-relaxed">
              Real-time audit console monitoring visitor sessions, bot/crawler detection, geographic origin, and pinpointing exact Google Maps API invocations across your food truck platform.
            </p>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadAllLogs}
              disabled={loading}
              className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-2xl text-xs transition-colors border border-slate-200 dark:border-slate-700 flex items-center gap-2 cursor-pointer shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Telemetry</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-2xl text-xs transition-all flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV Report</span>
            </button>

            <button
              type="button"
              onClick={handlePurgeOldLogs}
              disabled={purging}
              className="p-2.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-2xl transition-colors cursor-pointer border border-slate-200 dark:border-slate-800"
              title="Purge logs older than 30 days"
            >
              <Trash2 className={`w-4 h-4 ${purging ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 4 EXECUTIVE KPI CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-5">
          {/* Card 1: Live Pulse & 24h Visitors */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Active Right Now</span>
              <span className="flex items-center gap-1 text-[10px] text-emerald-600 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping inline-block" /> Live
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">{activeVisitorsNow}</div>
            <span className="text-[11px] text-slate-500 mt-0.5 block">{visitors24h} unique in last 24h</span>
          </div>

          {/* Card 2: Google Maps API Total Calls & Cost */}
          <div className="bg-amber-50/70 dark:bg-amber-950/30 p-4 rounded-2xl border border-amber-200/80 dark:border-amber-800">
            <div className="flex items-center justify-between text-amber-700 dark:text-amber-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Maps API Invocations</span>
              <MapPin className="w-3.5 h-3.5" />
            </div>
            <div className="text-2xl font-black text-amber-950 dark:text-amber-200">{totalMapsApiCalls}</div>
            <span className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 block">Est. Cost: ~${estimatedMapsCost}</span>
          </div>

          {/* Card 3: Human vs Bot Ratio */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Traffic Authenticity</span>
              <Bot className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {humanCount} <span className="text-sm font-medium text-slate-400">/ {sessions.length}</span>
            </div>
            <span className="text-[11px] text-slate-500 mt-0.5 block">
              {botPercentage}% identified as crawlers/bots
            </span>
          </div>

          {/* Card 4: Total Logged Sessions */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Recorded Sessions</span>
              <Database className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">{sessions.length}</div>
            <span className="text-[11px] text-slate-500 mt-0.5 block">{mapsEvents.length} detailed map event logs</span>
          </div>
        </div>
      </header>

      {/* SUB-NAVIGATION TABS */}
      <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl text-xs gap-1 border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setActiveTab('diagnostics')}
          className={`px-4 py-2 rounded-xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'diagnostics'
              ? 'bg-indigo-600 text-white font-black shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Activity className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span>🔬 Visitor Diagnostics &amp; Live Telemetry</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`px-4 py-2 rounded-xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'sessions'
              ? 'bg-indigo-600 text-white font-black shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>📋 Visitor Sessions ({sessions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('maps_audit')}
          className={`px-4 py-2 rounded-xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'maps_audit'
              ? 'bg-indigo-600 text-white font-black shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>🗺️ Google Maps API Audit ({totalMapsApiCalls})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('traffic_geo')}
          className={`px-4 py-2 rounded-xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'traffic_geo'
              ? 'bg-indigo-600 text-white font-black shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>📊 Traffic &amp; Geo Breakdown</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('bots')}
          className={`px-4 py-2 rounded-xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'bots'
              ? 'bg-indigo-600 text-white font-black shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Bot className="w-4 h-4" />
          <span>🤖 Bots &amp; Automated Scrapers ({botCount})</span>
        </button>
      </div>

      {/* TAB 0: VISITOR DIAGNOSTICS & LIVE TELEMETRY MATRIX */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-4">
          <VisitorDiagnosticsPanel onShowNotification={showNotify} />
        </div>
      )}

      {/* TAB 1: VISITOR SESSIONS LEDGER */}
      {activeTab === 'sessions' && (
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {/* Search Box */}
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by IP, city, landing page, browser, referrer, or user email..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Bot Filter */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-bold text-slate-400">Traffic:</span>
                <select
                  value={botFilter}
                  onChange={(e) => setBotFilter(e.target.value as any)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Traffic ({sessions.length})</option>
                  <option value="human_only">🟢 Humans Only ({humanCount})</option>
                  <option value="bot_only">🤖 Bots Only ({botCount})</option>
                </select>
              </div>

              {/* Device Filter */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-bold text-slate-400">Device:</span>
                <select
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value as any)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Devices</option>
                  <option value="desktop">💻 Desktop</option>
                  <option value="mobile">📱 Mobile</option>
                  <option value="tablet">📟 Tablet</option>
                  <option value="bot">🤖 Bot Agent</option>
                </select>
              </div>

              {/* Maps Trigger Filter */}
              <button
                type="button"
                onClick={() => setMapsCallFilter(prev => !prev)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                  mapsCallFilter
                    ? 'bg-amber-400 text-slate-950 border-amber-500 font-black shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Triggered Maps API</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>Showing {filteredSessions.length} of {sessions.length} visitor sessions</span>
              <span className="text-slate-500">Click any session row to inspect complete browser telemetry headers</span>
            </div>
          </div>

          {/* SESSIONS TABLE */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 text-[11px] font-black uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-4">Visitor / Identity</th>
                    <th className="px-5 py-4">Location &amp; IP</th>
                    <th className="px-5 py-4">Device &amp; OS</th>
                    <th className="px-5 py-4">Landing &amp; Current Page</th>
                    <th className="px-5 py-4 text-center">Maps API Pulls</th>
                    <th className="px-5 py-4">Traffic Type</th>
                    <th className="px-5 py-4 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSessions.map((session) => {
                    const isRecent = session.lastActiveAt >= fifteenMinutesAgo;
                    const mapsCount = session.mapsApiCallCount || 0;
                    const isMySession = session.sessionId === currentSessionId || (currentUser?.email && session.userEmail === currentUser.email);

                    return (
                      <tr
                        key={session.sessionId || session.id}
                        onClick={() => setSelectedSession(session)}
                        className={`transition-colors cursor-pointer ${
                          isMySession 
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-l-4 border-l-indigo-600 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50' 
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-850/50'
                        }`}
                      >
                        {/* Visitor / Identity */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              isMySession
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : session.isBot 
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60' 
                                : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60'
                            }`}>
                              {isMySession ? <Star className="w-4 h-4 fill-white text-white" /> : session.isBot ? <Bot className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <strong className="text-slate-900 dark:text-white font-bold block truncate max-w-[140px]">
                                  {session.userEmail || (session.sessionId ? session.sessionId.slice(0, 14) : 'Anonymous')}
                                </strong>
                                {isMySession && (
                                  <span className="text-[9px] font-black uppercase bg-indigo-200 text-indigo-950 dark:bg-indigo-900 dark:text-indigo-200 px-1.5 py-0.2 rounded-md">
                                    You (Active)
                                  </span>
                                )}
                                {isRecent && !isMySession && (
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" title="Active in last 15 mins" />
                                )}
                              </div>
                              <span className="text-[10px] text-slate-400 block font-mono">
                                {new Date(session.lastActiveAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {session.pageViewCount || 1} views
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Location & IP */}
                        <td className="px-5 py-4">
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-900 dark:text-white block truncate max-w-[160px]">
                              {session.location?.city ? `${session.location.city}, ${session.location.region || session.location.country}` : 'Pacific Northwest'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono block">
                              IP: {session.location?.ip || 'Client Cached'}
                            </span>
                          </div>
                        </td>

                        {/* Device & OS */}
                        <td className="px-5 py-4">
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-800 dark:text-slate-200 block">
                              {session.device?.browser || 'Browser'} · {session.device?.os || 'OS'}
                            </span>
                            <span className="text-[10px] text-slate-400 block font-mono">
                              {session.device?.screenResolution || '1920x1080'}
                            </span>
                          </div>
                        </td>

                        {/* Landing & Current Page */}
                        <td className="px-5 py-4">
                          <div className="space-y-0.5 max-w-xs">
                            <span className="font-bold text-indigo-600 dark:text-indigo-400 block truncate">
                              {session.currentPage || '/'}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate">
                              From: {session.referrerDomain || (session.referrer ? 'External' : 'Direct')}
                            </span>
                          </div>
                        </td>

                        {/* Maps API Pulls */}
                        <td className="px-5 py-4 text-center">
                          {mapsCount > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300">
                              <MapPin className="w-3 h-3 text-amber-600" />
                              {mapsCount} calls
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">0 calls</span>
                          )}
                        </td>

                        {/* Traffic Type */}
                        <td className="px-5 py-4">
                          {session.isBot ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300">
                              <Bot className="w-3 h-3" />
                              Bot ({session.botScore}%)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              Human Visitor
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedSession(session);
                            }}
                            className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                            title="Inspect Technical Telemetry"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredSessions.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-slate-400 italic">
                        No visitor sessions found matching your filter parameters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GOOGLE MAPS API DEEP AUDIT */}
      {activeTab === 'maps_audit' && (
        <div className="space-y-6">
          {/* Explanation Banner */}
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-3xl p-5 text-amber-950 dark:text-amber-200 space-y-3">
            <div className="flex items-center gap-2 font-black text-sm text-amber-900 dark:text-amber-200">
              <Zap className="w-5 h-5 text-amber-600 shrink-0" />
              <span>Google Maps API Invocations &amp; Billing Diagnostics</span>
            </div>
            <p className="text-xs leading-relaxed">
              Google Maps API billing is calculated primarily per <strong>Dynamic Map Load</strong> ($7.00 per 1,000 loads) and <strong>Geocoding Lookups</strong> ($5.00 per 1,000 requests). Below is the exact breakdown of which pages, features, and user journeys are triggering map loads.
            </p>
          </div>

          {/* Breakdown Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Breakdown by Page Origin */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                  <Layers className="w-4 h-4 text-amber-500" />
                  <span>Map Loads by Page Origin</span>
                </div>
                <span className="text-xs font-bold text-slate-400">{mapsCallsBySource.length} Pages</span>
              </div>

              <div className="space-y-2">
                {mapsCallsBySource.map(([page, count]) => {
                  const pct = totalMapsApiCalls > 0 ? Math.round((count / totalMapsApiCalls) * 100) : 0;
                  return (
                    <div key={page} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-800 dark:text-slate-200 font-mono truncate max-w-xs">{page}</span>
                        <span className="text-amber-600 dark:text-amber-400 font-black">{count} loads ({pct}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div className="bg-amber-500 h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Breakdown by Maps Service */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                  <BarChart3 className="w-4 h-4 text-indigo-500" />
                  <span>API Usage by Service Type</span>
                </div>
                <span className="text-xs font-bold text-slate-400">{mapsCallsByService.length} Services</span>
              </div>

              <div className="space-y-2">
                {mapsCallsByService.map(([service, count]) => {
                  const pct = totalMapsApiCalls > 0 ? Math.round((count / totalMapsApiCalls) * 100) : 0;
                  return (
                    <div key={service} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-800 dark:text-slate-200 capitalize">{service.replace(/_/g, ' ')}</span>
                        <span className="text-indigo-600 dark:text-indigo-400 font-black">{count} calls ({pct}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div className="bg-indigo-600 h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Real-time Event Stream */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                <Activity className="w-4 h-4 text-emerald-500" />
                <span>Recent Google Maps Event Stream (Last 200 Invocations)</span>
              </div>
              <span className="text-xs text-slate-400">Live feed</span>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {mapsEvents.map((evt, idx) => (
                <div key={evt.id || idx} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-black bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                      {evt.service}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{evt.sourcePage}</span>
                    <span className="text-slate-400 font-mono text-[11px] truncate">({evt.action})</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}

              {mapsEvents.length === 0 && (
                <div className="py-6 text-center text-slate-400 italic">
                  No Maps API events recorded yet. Navigate to the homepage map to generate events.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TRAFFIC & GEOGRAPHIC BREAKDOWN */}
      {activeTab === 'traffic_geo' && (
        <div className="space-y-6">
          <TrafficGeoAnalyticsModule 
            initialSessions={sessions} 
            onShowNotification={showNotify} 
          />
        </div>
      )}

      {/* TAB 4: BOTS & AUTOMATED SCRAPERS */}
      {activeTab === 'bots' && (
        <div className="space-y-5">
          <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/80 rounded-3xl p-5 text-rose-950 dark:text-rose-200 space-y-2">
            <div className="flex items-center gap-2 font-black text-sm text-rose-700 dark:text-rose-300">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              <span>Automated Bot &amp; Crawler Detection Heuristics</span>
            </div>
            <p className="text-xs leading-relaxed">
              Bots and automated scrapers consume server bandwidth and can trigger Google Maps API loads if they render client-side JavaScript. The platform runs client-side fingerprinting detecting Webdriver automation, headless Chrome, scraping user-agents, and phantom variables.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <strong className="text-xs font-black uppercase text-slate-900 dark:text-white">Flagged Bot Sessions ({botCount})</strong>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {sessions.filter(s => s.isBot).map(botSession => (
                <div key={botSession.sessionId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-850/50">
                  <div className="space-y-1 max-w-lg">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                        Bot Score: {botSession.botScore}%
                      </span>
                      <strong className="font-bold text-slate-900 dark:text-white">{botSession.device?.browser || 'Crawler'}</strong>
                      <span className="text-slate-400 font-mono text-[10px]">IP: {botSession.location?.ip || 'Unknown'}</span>
                    </div>
                    <p className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                      Flags: {(botSession.botFlags || []).join(', ') || 'Automated patterns detected'}
                    </p>
                    <span className="text-[10px] text-slate-400 font-mono block truncate">
                      UA: {botSession.device?.userAgent}
                    </span>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-black text-amber-600 block">
                      {botSession.mapsApiCallCount || 0} Maps API Pulls
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(botSession.lastActiveAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}

              {botCount === 0 && (
                <div className="p-8 text-center text-slate-400 italic">
                  No automated bots or malicious scrapers detected in current session logs.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TECHNICAL TELEMETRY & DIAGNOSTICS INSPECTION MODAL */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in">
          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-5xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <VisitorDiagnosticsPanel
                session={selectedSession}
                onClose={() => setSelectedSession(null)}
                onShowNotification={showNotify}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

