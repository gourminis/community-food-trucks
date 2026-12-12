import React, { useState, useEffect, useMemo } from 'react';
import { 
  Globe, TrendingUp, Users, MapPin, Activity, Clock, 
  Smartphone, Monitor, Tablet, Compass, Calendar, 
  Download, RefreshCw, Layers, ArrowUpRight, ArrowDownRight, 
  Eye, Zap, ShieldCheck, Sparkles, Filter, ChevronRight
} from 'lucide-react';
import { VisitorSession, MapsApiUsageEvent } from '../../types';
import { visitorTrackingService } from '../../services/visitorTrackingService';

interface TrafficGeoAnalyticsModuleProps {
  initialSessions?: VisitorSession[];
  onShowNotification?: (type: 'success' | 'error', message: string) => void;
}

type TimeRangeKey = '24h' | '7d' | '30d' | '90d' | '6m' | '1y' | 'all';

interface TimeBucket {
  label: string;
  timestamp: number;
  visits: number;
  uniqueVisitors: Set<string>;
  pageViews: number;
  mapsCalls: number;
}

export function TrafficGeoAnalyticsModule({ 
  initialSessions, 
  onShowNotification 
}: TrafficGeoAnalyticsModuleProps) {
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('30d');
  const [sessions, setSessions] = useState<VisitorSession[]>(initialSessions || []);
  const [loading, setLoading] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<'visits' | 'unique' | 'pageviews' | 'maps'>('visits');
  const [hoveredBucket, setHoveredBucket] = useState<TimeBucket | null>(null);
  const [hoveredHeatmapCell, setHoveredHeatmapCell] = useState<{ day: string; hour: number; count: number } | null>(null);

  // Fetch historical sessions when timeRange changes
  const loadHistoricalData = async (range: TimeRangeKey) => {
    setLoading(true);
    try {
      const data = await visitorTrackingService.getHistoricalSessions(range, 800);
      setSessions(data);
    } catch (err: any) {
      if (onShowNotification) onShowNotification('error', 'Failed to load historical analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistoricalData(timeRange);
  }, [timeRange]);

  // Compute time range date labels
  const dateRangeLabel = useMemo(() => {
    const now = new Date();
    let startDate = new Date();
    switch (timeRange) {
      case '24h':
        startDate.setHours(now.getHours() - 24);
        break;
      case '7d':
        startDate.setDate(now.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(now.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(now.getDate() - 90);
        break;
      case '6m':
        startDate.setMonth(now.getMonth() - 6);
        break;
      case '1y':
        startDate.setFullYear(now.getFullYear() - 1);
        break;
      case 'all':
        return 'All Time Platform Telemetry';
    }
    return `${startDate.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} – ${now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }, [timeRange]);

  // Total Summary Metrics
  const summary = useMemo(() => {
    const totalVisits = sessions.length;
    const uniqueTokens = new Set(sessions.map(s => s.visitorToken || s.sessionId)).size;
    const totalPageViews = sessions.reduce((acc, s) => acc + (s.pageViewCount || s.pageViews?.length || 1), 0);
    const totalMapsCalls = sessions.reduce((acc, s) => acc + (s.mapsApiCallCount || 0), 0);
    const avgDwellSeconds = totalVisits > 0 
      ? Math.round(sessions.reduce((acc, s) => acc + (s.totalDwellTimeSeconds || 0), 0) / totalVisits)
      : 0;
    const humanVisits = sessions.filter(s => !s.isBot).length;
    const botVisits = totalVisits - humanVisits;
    const humanPercentage = totalVisits > 0 ? Math.round((humanVisits / totalVisits) * 100) : 100;

    return {
      totalVisits,
      uniqueTokens,
      totalPageViews,
      totalMapsCalls,
      avgDwellSeconds,
      humanVisits,
      botVisits,
      humanPercentage
    };
  }, [sessions]);

  // Time Bucketing for Smooth Area / Trend Graphs
  const trendBuckets: TimeBucket[] = useMemo(() => {
    const now = Date.now();
    let numBuckets = 14;
    let bucketDurationMs = 24 * 60 * 60 * 1000; // 1 day default

    if (timeRange === '24h') {
      numBuckets = 24;
      bucketDurationMs = 60 * 60 * 1000; // 1 hour
    } else if (timeRange === '7d') {
      numBuckets = 7;
      bucketDurationMs = 24 * 60 * 60 * 1000;
    } else if (timeRange === '30d') {
      numBuckets = 30;
      bucketDurationMs = 24 * 60 * 60 * 1000;
    } else if (timeRange === '90d') {
      numBuckets = 18;
      bucketDurationMs = 5 * 24 * 60 * 60 * 1000; // 5 days
    } else if (timeRange === '6m') {
      numBuckets = 24;
      bucketDurationMs = 7 * 24 * 60 * 60 * 1000; // 1 week
    } else if (timeRange === '1y') {
      numBuckets = 12;
      bucketDurationMs = 30 * 24 * 60 * 60 * 1000; // 1 month
    } else {
      numBuckets = 20;
      bucketDurationMs = 14 * 24 * 60 * 60 * 1000;
    }

    const buckets: TimeBucket[] = [];
    const startTime = now - (numBuckets * bucketDurationMs);

    for (let i = 0; i < numBuckets; i++) {
      const bStart = startTime + (i * bucketDurationMs);
      const bDate = new Date(bStart);
      let label = '';

      if (timeRange === '24h') {
        label = bDate.toLocaleTimeString([], { hour: 'numeric' });
      } else if (timeRange === '7d' || timeRange === '30d') {
        label = bDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
      } else if (timeRange === '90d' || timeRange === '6m') {
        label = bDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
      } else {
        label = bDate.toLocaleDateString([], { month: 'short' });
      }

      buckets.push({
        label,
        timestamp: bStart,
        visits: 0,
        uniqueVisitors: new Set<string>(),
        pageViews: 0,
        mapsCalls: 0
      });
    }

    // Populate buckets
    sessions.forEach(s => {
      const sTime = s.lastActiveAt || s.firstSeenAt || now;
      for (let i = 0; i < buckets.length; i++) {
        const bStart = buckets[i].timestamp;
        const bEnd = bStart + bucketDurationMs;
        if (sTime >= bStart && (sTime < bEnd || i === buckets.length - 1)) {
          buckets[i].visits += 1;
          buckets[i].uniqueVisitors.add(s.visitorToken || s.sessionId);
          buckets[i].pageViews += (s.pageViewCount || s.pageViews?.length || 1);
          buckets[i].mapsCalls += (s.mapsApiCallCount || 0);
          break;
        }
      }
    });

    return buckets;
  }, [sessions, timeRange]);

  // Compute SVG Trend Graph Coordinates
  const graphValues = useMemo(() => {
    return trendBuckets.map(b => {
      switch (selectedMetric) {
        case 'unique': return b.uniqueVisitors.size;
        case 'pageviews': return b.pageViews;
        case 'maps': return b.mapsCalls;
        case 'visits':
        default: return b.visits;
      }
    });
  }, [trendBuckets, selectedMetric]);

  const maxGraphValue = Math.max(...graphValues, 5);

  const svgCoordinates = useMemo(() => {
    const width = 800;
    const height = 220;
    const padding = 20;

    if (trendBuckets.length === 0) return { path: '', area: '', points: [] };

    const dx = (width - padding * 2) / (trendBuckets.length - 1 || 1);
    const points = graphValues.map((val, idx) => {
      const x = padding + (idx * dx);
      const y = height - padding - ((val / maxGraphValue) * (height - padding * 2));
      return { x, y, val, bucket: trendBuckets[idx] };
    });

    const pathD = points.reduce((acc, p, i) => {
      return i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
    }, '');

    const areaD = `${pathD} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;

    return { path: pathD, area: areaD, points };
  }, [trendBuckets, graphValues, maxGraphValue]);

  // 7x24 Peak Activity Heatmap Data (Days x Hours)
  const heatmapData = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const grid: number[][] = Array(7).fill(0).map(() => Array(24).fill(0));

    sessions.forEach(s => {
      const d = new Date(s.lastActiveAt || Date.now());
      const dayIdx = d.getDay(); // 0 = Sun
      const hourIdx = d.getHours(); // 0-23
      grid[dayIdx][hourIdx] += 1;
    });

    let maxCell = 1;
    for (let d = 0; d < 7; d++) {
      for (let h = 0; h < 24; h++) {
        if (grid[d][h] > maxCell) maxCell = grid[d][h];
      }
    }

    return { days, grid, maxCell };
  }, [sessions]);

  // Geographic Breakdown (Cities, Regions, Metro Areas)
  const geoBreakdown = useMemo(() => {
    const cityMap = new Map<string, { count: number; mapsCalls: number; region: string; country: string; dwell: number }>();

    sessions.forEach(s => {
      const city = s.location?.city || 'Seattle Metro';
      const region = s.location?.region || 'WA';
      const country = s.location?.country || 'United States';
      const key = `${city}, ${region}`;

      const curr = cityMap.get(key) || { count: 0, mapsCalls: 0, region, country, dwell: 0 };
      curr.count += 1;
      curr.mapsCalls += (s.mapsApiCallCount || 0);
      curr.dwell += (s.totalDwellTimeSeconds || 0);
      cityMap.set(key, curr);
    });

    return Array.from(cityMap.entries())
      .map(([name, data]) => ({
        name,
        count: data.count,
        mapsCalls: data.mapsCalls,
        region: data.region,
        country: data.country,
        avgDwell: Math.round(data.dwell / (data.count || 1)),
        percentage: summary.totalVisits > 0 ? Math.round((data.count / summary.totalVisits) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [sessions, summary.totalVisits]);

  // Traffic Acquisition Sources Breakdown
  const sourceBreakdown = useMemo(() => {
    const srcMap = new Map<string, number>();

    sessions.forEach(s => {
      const ref = (s.referrer || '').toLowerCase();
      const domain = (s.referrerDomain || '').toLowerCase();
      let category = 'Direct / QR Code';

      if (!ref || ref === 'direct') {
        category = 'Direct / QR Code';
      } else if (domain.includes('google') || domain.includes('bing') || domain.includes('yahoo')) {
        category = 'Google / Search Engine';
      } else if (domain.includes('instagram') || domain.includes('facebook') || domain.includes('tiktok') || domain.includes('twitter') || domain.includes('x.com')) {
        category = 'Social Media (IG / TikTok / FB)';
      } else if (domain.includes('foodtruck') || domain.includes('catering')) {
        category = 'Food Truck Partner Links';
      } else {
        category = 'External Websites';
      }

      srcMap.set(category, (srcMap.get(category) || 0) + 1);
    });

    const colors: Record<string, string> = {
      'Direct / QR Code': 'bg-indigo-500 text-indigo-100 border-indigo-400',
      'Google / Search Engine': 'bg-emerald-500 text-emerald-100 border-emerald-400',
      'Social Media (IG / TikTok / FB)': 'bg-pink-500 text-pink-100 border-pink-400',
      'Food Truck Partner Links': 'bg-amber-500 text-amber-100 border-amber-400',
      'External Websites': 'bg-cyan-500 text-cyan-100 border-cyan-400'
    };

    return Array.from(srcMap.entries()).map(([label, count]) => ({
      label,
      count,
      percentage: summary.totalVisits > 0 ? Math.round((count / summary.totalVisits) * 100) : 0,
      colorClass: colors[label] || 'bg-slate-500 text-slate-100'
    })).sort((a, b) => b.count - a.count);
  }, [sessions, summary.totalVisits]);

  // Device & Platform Ecosystem
  const deviceBreakdown = useMemo(() => {
    let mobile = 0, desktop = 0, tablet = 0, bot = 0;
    const osMap = new Map<string, number>();
    const browserMap = new Map<string, number>();

    sessions.forEach(s => {
      const type = s.device?.deviceType || (s.isBot ? 'bot' : 'desktop');
      if (type === 'mobile') mobile++;
      else if (type === 'tablet') tablet++;
      else if (type === 'bot') bot++;
      else desktop++;

      const os = s.device?.os || 'macOS';
      osMap.set(os, (osMap.get(os) || 0) + 1);

      const br = s.device?.browser || 'Chrome';
      browserMap.set(br, (browserMap.get(br) || 0) + 1);
    });

    const total = sessions.length || 1;
    return {
      mobilePct: Math.round((mobile / total) * 100),
      desktopPct: Math.round((desktop / total) * 100),
      tabletPct: Math.round((tablet / total) * 100),
      botPct: Math.round((bot / total) * 100),
      mobileCount: mobile,
      desktopCount: desktop,
      tabletCount: tablet,
      botCount: bot,
      topOs: Array.from(osMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4),
      topBrowsers: Array.from(browserMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4)
    };
  }, [sessions]);

  // Top Visited Routes & Pages
  const topPages = useMemo(() => {
    const pageMap = new Map<string, { count: number; bounceCount: number }>();

    sessions.forEach(s => {
      const views = s.pageViews || [s.currentPage || '/'];
      views.forEach(p => {
        const curr = pageMap.get(p) || { count: 0, bounceCount: 0 };
        curr.count += 1;
        if (views.length === 1) curr.bounceCount += 1;
        pageMap.set(p, curr);
      });
    });

    return Array.from(pageMap.entries())
      .map(([path, data]) => ({
        path,
        count: data.count,
        bounceRate: data.count > 0 ? Math.round((data.bounceCount / data.count) * 100) : 0,
        percentage: summary.totalPageViews > 0 ? Math.round((data.count / summary.totalPageViews) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [sessions, summary.totalPageViews]);

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & HISTORICAL TIME RANGE SELECTOR */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                Historical Traffic &amp; Regional Geo Engine
              </span>
              <span className="text-xs font-bold text-slate-500">
                {dateRangeLabel}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Web Traffic Analytics &amp; Geographic Distribution
            </h2>
            <p className="text-xs text-slate-500 max-w-2xl mt-0.5">
              Long-term persistent visitor telemetry, multi-metric area trends, 7x24 peak activity heatmap, and regional food truck foodie acquisition channels.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadHistoricalData(timeRange)}
              disabled={loading}
              className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs border border-slate-200 dark:border-slate-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Range</span>
            </button>
          </div>
        </div>

        {/* 7 TIME RANGE BUTTON PRESETS */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 dark:bg-slate-950 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <span className="text-[11px] font-black uppercase text-slate-400 px-2 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> Range:
          </span>

          {[
            { key: '24h', label: 'Last 24h' },
            { key: '7d', label: '7 Days' },
            { key: '30d', label: '30 Days' },
            { key: '90d', label: '90 Days' },
            { key: '6m', label: '6 Months' },
            { key: '1y', label: '1 Year' },
            { key: 'all', label: 'All Time' }
          ].map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => setTimeRange(preset.key as TimeRangeKey)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                timeRange === preset.key
                  ? 'bg-indigo-600 text-white shadow-xs scale-102'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. 4 EXECUTIVE KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        
        {/* Card 1: Total Visits */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Total Platform Visits</span>
            <Activity className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {summary.totalVisits.toLocaleString()}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-bold pt-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>{summary.humanPercentage}% Verified Human Traffic</span>
          </div>
        </div>

        {/* Card 2: Unique Visitors */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Unique Foodies &amp; Clients</span>
            <Users className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {summary.uniqueTokens.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 pt-1">
            Avg {summary.totalVisits > 0 ? (summary.totalPageViews / summary.totalVisits).toFixed(1) : 1} views per visitor
          </div>
        </div>

        {/* Card 3: Total Page Views */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Total Route Views</span>
            <Eye className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {summary.totalPageViews.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 pt-1">
            Avg Dwell: <strong className="text-slate-800 dark:text-slate-200">{summary.avgDwellSeconds}s</strong> per visit
          </div>
        </div>

        {/* Card 4: Google Maps API Invocations */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Maps API Invocations</span>
            <MapPin className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400">
            {summary.totalMapsCalls.toLocaleString()}
          </div>
          <div className="text-[11px] text-amber-700 dark:text-amber-300 pt-1 font-medium">
            Est. Cost: ${(summary.totalMapsCalls * 0.007).toFixed(2)}
          </div>
        </div>

      </div>

      {/* 3. INTERACTIVE MULTI-METRIC AREA TREND GRAPH */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-500 block">
              Temporal Trajectory
            </span>
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Traffic Volume &amp; Interaction Curve ({dateRangeLabel})
            </h3>
          </div>

          {/* Metric Switcher Tabs */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl text-xs">
            {[
              { key: 'visits', label: 'Total Visits' },
              { key: 'unique', label: 'Unique Visitors' },
              { key: 'pageviews', label: 'Page Views' },
              { key: 'maps', label: 'Maps API Calls' }
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setSelectedMetric(m.key as any)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                  selectedMetric === m.key
                    ? 'bg-indigo-600 text-white font-black shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* SVG Area Chart Container */}
        <div className="relative pt-2">
          {hoveredBucket && (
            <div className="absolute top-2 right-4 bg-slate-900 text-white text-xs px-3 py-1.5 rounded-xl shadow-lg pointer-events-none z-10 border border-slate-700 animate-in fade-in">
              <span className="font-bold block text-indigo-300">{hoveredBucket.label}</span>
              <span className="font-mono">
                {selectedMetric === 'unique' ? `${hoveredBucket.uniqueVisitors.size} Unique Visitors` :
                 selectedMetric === 'pageviews' ? `${hoveredBucket.pageViews} Page Views` :
                 selectedMetric === 'maps' ? `${hoveredBucket.mapsCalls} Maps Invocations` :
                 `${hoveredBucket.visits} Total Visits`}
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 800 220"
              className="w-full h-48 sm:h-56 select-none"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="mapsGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Horizontal Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = 200 - (ratio * 160);
                return (
                  <line
                    key={idx}
                    x1="20"
                    y1={y}
                    x2="780"
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity="0.08"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {/* Area Fill */}
              {svgCoordinates.area && (
                <path
                  d={svgCoordinates.area}
                  fill={selectedMetric === 'maps' ? 'url(#mapsGradient)' : 'url(#areaGradient)'}
                />
              )}

              {/* Main Line Stroke */}
              {svgCoordinates.path && (
                <path
                  d={svgCoordinates.path}
                  fill="none"
                  stroke={selectedMetric === 'maps' ? '#f59e0b' : '#6366f1'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Data Point Circles */}
              {svgCoordinates.points.map((p, idx) => (
                <g key={idx} className="cursor-pointer">
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="4.5"
                    fill={selectedMetric === 'maps' ? '#f59e0b' : '#6366f1'}
                    stroke="#ffffff"
                    strokeWidth="2"
                    onMouseEnter={() => setHoveredBucket(p.bucket)}
                    onMouseLeave={() => setHoveredBucket(null)}
                    className="hover:scale-150 transition-transform origin-center"
                  />
                </g>
              ))}
            </svg>
          </div>

          {/* X-Axis Date Labels */}
          <div className="flex justify-between text-[11px] font-mono text-slate-400 px-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {trendBuckets.filter((_, idx) => idx % Math.ceil(trendBuckets.length / 8) === 0).map((b, idx) => (
              <span key={idx}>{b.label}</span>
            ))}
          </div>
        </div>
      </div>

      {/* 4. 7x24 PEAK VISITOR ACTIVITY HEATMAP (DAY OF WEEK x HOUR) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 block">
              Behavioral Heatmap
            </span>
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Peak Traffic Density (7 Days × 24 Hours)
            </h3>
            <p className="text-xs text-slate-500">
              Identifies optimal food truck rush windows, lunch rushes (11am-2pm), and evening peaks.
            </p>
          </div>

          {hoveredHeatmapCell && (
            <div className="bg-purple-100 text-purple-950 dark:bg-purple-950 dark:text-purple-200 px-3 py-1.5 rounded-xl text-xs font-bold font-mono">
              {hoveredHeatmapCell.day} at {hoveredHeatmapCell.hour}:00 · {hoveredHeatmapCell.count} visits
            </div>
          )}
        </div>

        {/* Heatmap Grid */}
        <div className="overflow-x-auto">
          <div className="min-w-[640px] space-y-1.5">
            {/* Hour Labels */}
            <div className="grid grid-cols-[48px_repeat(24,1fr)] gap-1 text-[9px] font-mono text-slate-400 text-center pb-1">
              <span />
              {Array.from({ length: 24 }).map((_, h) => (
                <span key={h}>{h}</span>
              ))}
            </div>

            {/* 7 Days Matrix */}
            {heatmapData.days.map((dayName, dIdx) => (
              <div key={dayName} className="grid grid-cols-[48px_repeat(24,1fr)] gap-1 items-center">
                <span className="text-xs font-bold text-slate-500">{dayName}</span>
                {heatmapData.grid[dIdx].map((val, hIdx) => {
                  const intensity = val > 0 ? Math.min(4, Math.ceil((val / heatmapData.maxCell) * 4)) : 0;
                  const bgColors = [
                    'bg-slate-100 dark:bg-slate-800/60',
                    'bg-indigo-200 dark:bg-indigo-900/60',
                    'bg-indigo-400 dark:bg-indigo-700',
                    'bg-indigo-600 text-white',
                    'bg-purple-600 text-white'
                  ];

                  return (
                    <div
                      key={hIdx}
                      onMouseEnter={() => setHoveredHeatmapCell({ day: dayName, hour: hIdx, count: val })}
                      onMouseLeave={() => setHoveredHeatmapCell(null)}
                      className={`h-7 rounded-lg transition-all flex items-center justify-center text-[10px] font-mono font-bold cursor-pointer hover:scale-110 hover:shadow-xs ${bgColors[intensity]}`}
                      title={`${dayName} ${hIdx}:00 - ${val} visits`}
                    >
                      {val > 0 ? val : ''}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5. GEOGRAPHIC METRO RANKINGS & TRAFFIC ACQUISITION SOURCES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        
        {/* TOP CITIES & METRO RANKINGS */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
              <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Top Geographic Markets &amp; Cities</span>
            </div>
            <span className="text-xs text-slate-400 font-mono">{geoBreakdown.length} Markets</span>
          </div>

          <div className="space-y-3">
            {geoBreakdown.map((geo, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-mono font-bold flex items-center justify-center">
                      #{idx + 1}
                    </span>
                    <strong className="text-slate-900 dark:text-white font-bold">{geo.name}</strong>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-slate-500">
                    <span>{geo.count} visits ({geo.percentage}%)</span>
                    <span className="text-amber-600 font-bold">{geo.mapsCalls} maps</span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(6, geo.percentage)}%` }}
                  />
                </div>
              </div>
            ))}

            {geoBreakdown.length === 0 && (
              <div className="text-center py-6 text-slate-400 text-xs italic">
                No geographic location data available for this range.
              </div>
            )}
          </div>
        </div>

        {/* TRAFFIC ACQUISITION CHANNELS */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
              <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Traffic Acquisition &amp; Referrer Sources</span>
            </div>
            <span className="text-xs text-slate-400 font-mono">{sourceBreakdown.length} Channels</span>
          </div>

          <div className="space-y-3">
            {sourceBreakdown.map((src, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className={`w-3 h-3 rounded-full ${src.colorClass.split(' ')[0]}`} />
                    <strong className="text-slate-900 dark:text-white font-bold">{src.label}</strong>
                  </div>
                  <span className="font-mono text-slate-500 font-bold">
                    {src.count} ({src.percentage}%)
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className={`h-full ${src.colorClass.split(' ')[0]} rounded-full transition-all duration-500`}
                    style={{ width: `${Math.max(6, src.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* 6. DEVICE ECOSYSTEM & TOP VISITED FOOD TRUCK ROUTES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        
        {/* DEVICE & PLATFORM BREAKDOWN */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
              <Monitor className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>Device &amp; Operating System Ecosystem</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700">
              <Smartphone className="w-5 h-5 mx-auto text-indigo-500 mb-1" />
              <span className="text-[10px] font-black uppercase text-slate-400 block">Mobile</span>
              <strong className="text-base font-black text-slate-900 dark:text-white">{deviceBreakdown.mobilePct}%</strong>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700">
              <Monitor className="w-5 h-5 mx-auto text-emerald-500 mb-1" />
              <span className="text-[10px] font-black uppercase text-slate-400 block">Desktop</span>
              <strong className="text-base font-black text-slate-900 dark:text-white">{deviceBreakdown.desktopPct}%</strong>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700">
              <Tablet className="w-5 h-5 mx-auto text-purple-500 mb-1" />
              <span className="text-[10px] font-black uppercase text-slate-400 block">Tablet</span>
              <strong className="text-base font-black text-slate-900 dark:text-white">{deviceBreakdown.tabletPct}%</strong>
            </div>
          </div>

          {/* Top OS and Browsers */}
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
              <span className="text-[10px] font-black uppercase text-slate-400 block mb-1">Top Operating Systems:</span>
              <div className="space-y-1 font-mono">
                {deviceBreakdown.topOs.map(([os, cnt], idx) => (
                  <div key={idx} className="flex justify-between text-[11px]">
                    <span className="text-slate-700 dark:text-slate-300">{os}</span>
                    <strong className="text-slate-900 dark:text-white">{cnt}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
              <span className="text-[10px] font-black uppercase text-slate-400 block mb-1">Top Browsers:</span>
              <div className="space-y-1 font-mono">
                {deviceBreakdown.topBrowsers.map(([br, cnt], idx) => (
                  <div key={idx} className="flex justify-between text-[11px]">
                    <span className="text-slate-700 dark:text-slate-300">{br}</span>
                    <strong className="text-slate-900 dark:text-white">{cnt}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* TOP VISITED ROUTES & PAGES */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
              <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Top Visited Food Truck Pages &amp; URLs</span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {topPages.map((pg, idx) => (
              <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <strong className="font-mono text-slate-900 dark:text-white truncate block">
                    {pg.path}
                  </strong>
                </div>

                <div className="flex items-center gap-3 shrink-0 font-mono text-slate-500">
                  <span>{pg.count} views</span>
                  <span className="text-slate-400">({pg.percentage}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
