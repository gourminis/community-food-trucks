import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { 
  TrendingUp, Search, MapPin, Eye, MousePointerClick, Award, 
  ArrowUpRight, ArrowDownRight, ArrowRight, Download, Filter, RefreshCw, 
  Calendar, Clock, Globe, ShieldCheck, CheckCircle2, ChevronRight, 
  ExternalLink, Smartphone, Monitor, Tablet, Zap, BarChart2,
  PieChart as PieIcon, Activity, Sparkles, Copy, Check, DollarSign,
  Users, Star, FileText, CheckCircle, AlertCircle, ShoppingBag, Shield
} from 'lucide-react';
import { 
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Cell,
  PieChart, Pie
} from 'recharts';
import { 
  seoAnalyticsService, 
  INITIAL_SEO_KEYWORDS, 
  INITIAL_LANDING_PAGES, 
  generateTrendPoints,
  RealtimeLandingEvent,
  KeywordPerformance,
  LandingPagePattern,
  TimeSeriesTrendPoint
} from '../../services/seoAnalyticsService';
import { pingGoogleSearchConsole } from '../../utils/sitemapGenerator';
import { Link } from 'react-router-dom';
import { truckService } from '../../services/truckService';
import { Truck } from '../../types';
import { 
  analyticsAggregationService, 
  PlatformFirestoreMetrics, 
  AnalyticsTimeframe 
} from '../../services/analyticsAggregationService';
import { visitorTrackingService } from '../../services/visitorTrackingService';
import { VisitorSession } from '../../types';
import { ShiftCalendarHeatmapWidget } from './ShiftCalendarHeatmapWidget';
import { UtmAttributionAnalytics } from './UtmAttributionAnalytics';

interface AnalyticsDashboardProps {
  embedded?: boolean;
}

// Custom currency / metric tooltip for charts
const CustomMetricTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-800 text-xs space-y-1 z-50">
        <p className="font-bold text-slate-300">{label}</p>
        {payload.map((entry: any, index: number) => {
          const isCurrency = entry.name?.toLowerCase().includes('revenue') || 
                             entry.name?.toLowerCase().includes('sales') || 
                             entry.name?.toLowerCase().includes('$');
          const displayVal = typeof entry.value === 'number'
            ? (isCurrency ? `$${entry.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : entry.value.toLocaleString())
            : entry.value;

          return (
            <p key={`tip-${index}`} style={{ color: entry.color }} className="font-semibold flex items-center justify-between gap-4">
              <span>{entry.name}:</span>
              <span className="font-mono">{displayVal}</span>
            </p>
          );
        })}
      </div>
    );
  }
  return null;
};

const CHART_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6'];
const SOURCE_COLORS = ['#6366f1', '#10b981', '#ec4899', '#f59e0b', '#06b6d4', '#8b5cf6'];

export function AnalyticsDashboard({ embedded = false }: AnalyticsDashboardProps) {
  // Navigation & view states
  const [activeMainTab, setActiveMainTab] = useState<'overview' | 'traffic' | 'sales' | 'shifts' | 'users' | 'reviews' | 'seo'>('overview');
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('30d');
  
  // Live Firestore aggregation state
  const [metrics, setMetrics] = useState<PlatformFirestoreMetrics | null>(null);
  const [visitorSessions, setVisitorSessions] = useState<VisitorSession[]>([]);
  const [isLoadingMetrics, setIsLoadingMetrics] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshedTime, setLastRefreshedTime] = useState<string>('');
  const [trafficMetricToggle, setTrafficMetricToggle] = useState<'all' | 'visits' | 'unique' | 'pageviews' | 'maps'>('all');
  
  // Search & filter states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCounty, setSelectedCounty] = useState<string>('All');
  const [selectedRole, setSelectedRole] = useState<string>('All');
  const [selectedSalesStatus, setSelectedSalesStatus] = useState<string>('All');
  const [seoTab, setSeoTab] = useState<'keywords' | 'volume' | 'landings' | 'live'>('keywords');
  const [chartMetric, setChartMetric] = useState<'all' | 'impressions' | 'clicks' | 'inquiries'>('all');
  
  // SEO & crawler ping state
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [isPingingSearchConsole, setIsPingingSearchConsole] = useState(false);
  const [lastPingStatus, setLastPingStatus] = useState<string | null>(null);
  const [liveKeywords, setLiveKeywords] = useState<KeywordPerformance[]>(INITIAL_SEO_KEYWORDS);
  const [liveLandingPages, setLiveLandingPages] = useState<LandingPagePattern[]>(INITIAL_LANDING_PAGES);
  const [trendData, setTrendData] = useState<TimeSeriesTrendPoint[]>(() => generateTrendPoints(30));
  const [liveEvents, setLiveEvents] = useState<RealtimeLandingEvent[]>(() => seoAnalyticsService.getRecentLandingEvents());
  const [platformTrucks, setPlatformTrucks] = useState<Truck[]>([]);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);

  // 1. Fetch live metrics from Firestore collections
  const loadFirestoreMetrics = useCallback(async (tf: AnalyticsTimeframe, isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setIsLoadingMetrics(true);
    setErrorAlert(null);

    try {
      const [data, sessionsData] = await Promise.all([
        analyticsAggregationService.calculatePlatformFirestoreMetrics(tf),
        visitorTrackingService.getHistoricalSessions(tf === 'all' ? 'all' : tf === '90d' ? '90d' : tf === '7d' ? '7d' : '30d', 500)
      ]);
      setMetrics(data);
      setVisitorSessions(sessionsData);

      const seoSnapshot = await seoAnalyticsService.fetchLiveSeoAnalytics(tf, sessionsData);
      setLiveKeywords(seoSnapshot.keywords);
      setLiveLandingPages(seoSnapshot.landingPages);
      setTrendData(seoSnapshot.trendPoints);
      setLiveEvents(seoSnapshot.liveEvents);

      setLastRefreshedTime(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }));
    } catch (err: any) {
      console.error('Failed to load live Firestore metrics:', err);
      setErrorAlert(err?.message || 'Unable to synchronize platform telemetry from Firestore. Please verify database permissions.');
    } finally {
      setIsLoadingMetrics(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFirestoreMetrics(timeframe);
  }, [timeframe, loadFirestoreMetrics]);

  useEffect(() => {
    let isMounted = true;
    truckService.getAllTrucks().then(trucks => {
      if (isMounted && trucks && trucks.length > 0) {
        setPlatformTrucks(trucks);
      }
    }).catch(err => console.warn('Could not load platform trucks:', err));
    return () => { isMounted = false; };
  }, []);

  // 2. Recharts: Multi-Metric Site Visitor Area Trends
  const visitorTimeSeriesData = useMemo(() => {
    const numBuckets = timeframe === '7d' ? 7 : timeframe === '90d' ? 18 : timeframe === 'all' ? 24 : 30;
    const bucketDurationMs = timeframe === '7d' 
      ? 24 * 60 * 60 * 1000 
      : timeframe === '90d' 
      ? 5 * 24 * 60 * 60 * 1000 
      : timeframe === 'all' 
      ? 14 * 24 * 60 * 60 * 1000 
      : 24 * 60 * 60 * 1000;

    const now = Date.now();
    const startTime = now - (numBuckets * bucketDurationMs);
    const buckets: Array<{
      label: string;
      timestamp: number;
      visits: number;
      uniqueVisitors: Set<string>;
      pageViews: number;
      mapsCalls: number;
    }> = [];

    for (let i = 0; i < numBuckets; i++) {
      const bStart = startTime + (i * bucketDurationMs);
      const bDate = new Date(bStart);
      const label = bDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
      buckets.push({
        label,
        timestamp: bStart,
        visits: 0,
        uniqueVisitors: new Set<string>(),
        pageViews: 0,
        mapsCalls: 0
      });
    }

    visitorSessions.forEach(s => {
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

    return buckets.map(b => ({
      label: b.label,
      visits: b.visits,
      uniqueVisitors: b.uniqueVisitors.size,
      pageViews: b.pageViews,
      mapsCalls: b.mapsCalls
    }));
  }, [visitorSessions, timeframe]);

  // 3. Recharts: Geographic Acquisition Sources Donut Data
  const geoSourceDonutData = useMemo(() => {
    const srcMap = new Map<string, number>();

    visitorSessions.forEach(s => {
      const ref = (s.referrer || '').toLowerCase();
      const domain = (s.referrerDomain || '').toLowerCase();
      let category = 'Direct / QR Code';

      if (!ref || ref === 'direct') {
        category = 'Direct / QR Code';
      } else if (domain.includes('google') || domain.includes('bing') || domain.includes('yahoo')) {
        category = 'Google / Search';
      } else if (domain.includes('instagram') || domain.includes('facebook') || domain.includes('tiktok') || domain.includes('twitter') || domain.includes('x.com')) {
        category = 'Social Media (IG/FB)';
      } else if (domain.includes('foodtruck') || domain.includes('catering')) {
        category = 'Food Truck Profiles';
      } else {
        category = 'External Links';
      }

      srcMap.set(category, (srcMap.get(category) || 0) + 1);
    });

    const total = visitorSessions.length || 1;
    const defaultSources = [
      { name: 'Direct / QR Code', value: 0 },
      { name: 'Google / Search', value: 0 },
      { name: 'Social Media (IG/FB)', value: 0 },
      { name: 'Food Truck Profiles', value: 0 },
      { name: 'External Links', value: 0 }
    ];

    defaultSources.forEach(ds => {
      if (!srcMap.has(ds.name)) srcMap.set(ds.name, 0);
    });

    return Array.from(srcMap.entries()).map(([name, value], idx) => ({
      name,
      value: Math.max(value, 0),
      percentage: total > 0 ? Math.round((value / total) * 100) : 0,
      color: SOURCE_COLORS[idx % SOURCE_COLORS.length]
    })).sort((a, b) => b.value - a.value);
  }, [visitorSessions]);

  // 4. Recharts: Peak-Hour Visit Bar Distribution (24-Hour)
  const peakHourVisitData = useMemo(() => {
    const hourCounts = Array(24).fill(0);
    const mapsCounts = Array(24).fill(0);

    visitorSessions.forEach(s => {
      const d = new Date(s.lastActiveAt || Date.now());
      const h = d.getHours();
      hourCounts[h] += 1;
      mapsCounts[h] += (s.mapsApiCallCount || 0);
    });

    return hourCounts.map((count, h) => {
      const isAm = h < 12;
      const hourNum = h % 12 === 0 ? 12 : h % 12;
      const label = `${hourNum} ${isAm ? 'AM' : 'PM'}`;
      const isPeak = (h >= 11 && h <= 14) || (h >= 17 && h <= 20); // Lunch & Dinner rushes

      return {
        hour: label,
        rawHour: h,
        visits: count,
        mapsCalls: mapsCounts[h],
        isPeak
      };
    });
  }, [visitorSessions]);

  // Filtered keywords for SEO tab
  const filteredKeywords = useMemo(() => {
    return liveKeywords.filter((item) => {
      const matchesCounty = selectedCounty === 'All' || item.county === selectedCounty;
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery = !q || 
        item.keyword.toLowerCase().includes(q) || 
        item.city.toLowerCase().includes(q) ||
        item.targetUrl.toLowerCase().includes(q);

      return matchesCounty && matchesQuery;
    });
  }, [liveKeywords, selectedCounty, searchQuery]);

  // Filtered landing pages
  const filteredLandingPages = useMemo(() => {
    return liveLandingPages.filter((page) => {
      const matchesCounty = selectedCounty === 'All' || page.county === selectedCounty;
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery = !q || 
        page.cityName.toLowerCase().includes(q) || 
        page.path.toLowerCase().includes(q);

      return matchesCounty && matchesQuery;
    });
  }, [liveLandingPages, selectedCounty, searchQuery]);

  // Filtered sales ledger
  const filteredSalesList = useMemo(() => {
    if (!metrics) return [];
    return metrics.sales.recentSales.filter(s => {
      const matchesStatus = selectedSalesStatus === 'All' || s.status.toLowerCase() === selectedSalesStatus.toLowerCase();
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery = !q || 
        (s.truckName && s.truckName.toLowerCase().includes(q)) ||
        (s.clientName && s.clientName.toLowerCase().includes(q)) ||
        (s.paymentMethod && s.paymentMethod.toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [metrics, selectedSalesStatus, searchQuery]);

  // Filtered users directory
  const filteredUsersList = useMemo(() => {
    if (!metrics) return [];
    return metrics.users.recentUsers.filter(u => {
      const matchesRole = selectedRole === 'All' || u.role.toLowerCase() === selectedRole.toLowerCase();
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery = !q || 
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q));
      return matchesRole && matchesQuery;
    });
  }, [metrics, selectedRole, searchQuery]);

  // Handlers
  const handleManualRefresh = () => {
    loadFirestoreMetrics(timeframe, true);
  };

  const handleCopy = (url: string) => {
    const fullUrl = `${window.location.origin}${url}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2500);
  };

  const handleTriggerSearchConsolePing = async () => {
    setIsPingingSearchConsole(true);
    setLastPingStatus(null);
    try {
      const pingRes = await pingGoogleSearchConsole({
        entityType: 'sitemap_refresh',
        identifier: 'washington_state_catering_catalog',
        title: 'Washington State Catering Catalog & Food Truck Profiles',
        baseUrl: window.location.origin
      });
      setLastPingStatus(`Pinged Search Console & IndexNow (${pingRes.results.length} engines acknowledged)`);
      setTimeout(() => setLastPingStatus(null), 5000);
    } catch (err: any) {
      setLastPingStatus('Ping submitted with local crawler beacon');
      setTimeout(() => setLastPingStatus(null), 4000);
    } finally {
      setIsPingingSearchConsole(false);
    }
  };

  const handleExportAggregatedMetricsCsv = () => {
    if (!metrics) return;

    const lines: string[] = [];
    const timestamp = new Date().toISOString();
    
    // Header & Meta
    lines.push('=== PLATFORM ANALYTICS AGGREGATED METRICS REPORT ===');
    lines.push(`Export Generated,${timestamp}`);
    lines.push(`Selected Timeframe,${timeframe}`);
    lines.push(`Database Source,Firestore (ai-studio-8a3aa6f6-d9aa-48e7-835f-d5f0358fb551)`);
    lines.push('');

    // 1. EXECUTIVE KPI SUMMARY
    lines.push('=== 1. EXECUTIVE KPI METRICS ===');
    lines.push('Metric Name,Value,Notes');
    lines.push(`Total Gross Invoiced ($),${metrics.sales.totalInvoiced.toFixed(2)},Gross amount from sales and catering invoices`);
    lines.push(`Total Revenue Collected ($),${metrics.sales.totalRevenueCollected.toFixed(2)},Net receipts collected`);
    lines.push(`Outstanding Receivables ($),${metrics.sales.outstandingReceivables.toFixed(2)},Pending invoice balances`);
    lines.push(`WA State Sales Tax (6.5%) ($),${metrics.sales.stateSalesTaxCollected.toFixed(2)},Washington DOR tax remittance`);
    lines.push(`Local Sales Tax ($),${metrics.sales.localSalesTaxCollected.toFixed(2)},Municipal and regional tax share`);
    lines.push(`Average Order Ticket ($),${metrics.sales.averageTicketSize.toFixed(2)},Average transaction size`);
    lines.push(`Paid Sales Count,${metrics.sales.paidSalesCount},Completed sales orders`);
    lines.push(`Pending Sales Count,${metrics.sales.pendingSalesCount},Invoices awaiting settlement`);
    lines.push(`Total Shifts Booked,${metrics.shifts.totalShifts},Shift spot bookings in timeframe`);
    lines.push(`Confirmed Shifts,${metrics.shifts.confirmedShifts},Confirmed operational slots`);
    lines.push(`Pending Shifts,${metrics.shifts.pendingShifts},Pending slot requests`);
    lines.push(`Completed Past Shifts,${metrics.shifts.completedShifts},Finished service dates`);
    lines.push(`Total User Accounts,${metrics.users.totalUsers},Community and vendor accounts`);
    lines.push(`Verified Accounts Count,${metrics.users.verifiedUsersCount},Verified email accounts`);
    lines.push(`Platform Rating (out of 5.0),${metrics.reviews.averageRating.toFixed(1)},Average customer rating score`);
    lines.push(`Total Customer Reviews,${metrics.reviews.totalReviews},Diner reviews logged`);
    lines.push(`Verified Customer Review Share (%),${metrics.reviews.verifiedCustomerPct}%,Verified diner submissions`);
    lines.push('');

    // 2. SALES LEDGER DETAIL
    lines.push('=== 2. SALES LEDGER DETAIL ===');
    lines.push('Transaction ID,Vendor / Truck,Client / Customer,Gross Amount ($),State Tax ($),Local Tax ($),Status,Payment Method,Date');
    if (metrics.sales.recentSales.length === 0) {
      lines.push('No sales transactions recorded in current timeframe,,,,,,,,');
    } else {
      metrics.sales.recentSales.forEach(s => {
        lines.push([
          `"${s.id}"`,
          `"${(s.truckName || 'Gourmet Fleet').replace(/"/g, '""')}"`,
          `"${(s.clientName || 'Direct Diner').replace(/"/g, '""')}"`,
          s.amount.toFixed(2),
          (s.stateTax || 0).toFixed(2),
          (s.localTax || 0).toFixed(2),
          `"${s.status}"`,
          `"${(s.paymentMethod || 'Square POS').replace(/"/g, '""')}"`,
          `"${s.date || ''}"`
        ].join(','));
      });
    }
    lines.push('');

    // 3. SHIFTS & SPOT OCCUPANCY DETAIL
    lines.push('=== 3. SHIFTS & SPOT OCCUPANCY DETAIL ===');
    lines.push('Shift ID,Date,Time Slot,Operating Hours,Venue Location,Truck Vendor,Daily Fee ($),Status');
    if (metrics.shifts.recentShifts.length === 0) {
      lines.push('No shifts recorded in current timeframe,,,,,,,');
    } else {
      metrics.shifts.recentShifts.forEach(sh => {
        lines.push([
          `"${sh.id}"`,
          `"${sh.date}"`,
          `"${(sh.timeSlot || 'Lunch').replace(/"/g, '""')}"`,
          `"${sh.startTime || '11:00 AM'} - ${sh.endTime || '2:30 PM'}"`,
          `"${(sh.locationName || 'Venue Lot').replace(/"/g, '""')}"`,
          `"${(sh.truckName || 'Assigned Vendor').replace(/"/g, '""')}"`,
          (sh.fee || 0).toFixed(2),
          `"${sh.status}"`
        ].join(','));
      });
    }
    lines.push('');

    // 4. CUSTOMER REVIEWS DETAIL
    lines.push('=== 4. CUSTOMER REVIEWS DETAIL ===');
    lines.push('Review ID,Author Name,Truck Vendor,Rating (1-5),Verified Diner,Source,Comment');
    if (metrics.reviews.recentReviews.length === 0) {
      lines.push('No customer reviews recorded in current timeframe,,,,,,');
    } else {
      metrics.reviews.recentReviews.forEach(r => {
        lines.push([
          `"${r.id}"`,
          `"${(r.authorName || 'Verified Diner').replace(/"/g, '""')}"`,
          `"${(r.truckName || 'Gourmet Truck').replace(/"/g, '""')}"`,
          r.rating,
          r.isVerified ? 'Yes' : 'No',
          `"${r.source || 'local'}"`,
          `"${(r.comment || '').replace(/"/g, '""')}"`
        ].join(','));
      });
    }
    lines.push('');

    // 5. USER COMMUNITY BREAKDOWN
    lines.push('=== 5. USER ACCOUNTS & COMMUNITY ROLES ===');
    lines.push('Role Key,Role Title,Accounts Count,Share (%)');
    metrics.users.roleBreakdown.forEach(rb => {
      lines.push([
        `"${rb.role}"`,
        `"${rb.label}"`,
        rb.count,
        `${rb.percentage}%`
      ].join(','));
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `aggregated_metrics_report_${timeframe}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportSalesOnlyCsv = () => {
    if (!metrics) return;
    const lines = [
      'Transaction ID,Vendor / Truck,Client / Customer,Gross Amount ($),State Tax ($),Local Tax ($),Status,Payment Method,Date',
      ...metrics.sales.recentSales.map(s => [
        `"${s.id}"`,
        `"${(s.truckName || 'Gourmet Fleet').replace(/"/g, '""')}"`,
        `"${(s.clientName || 'Direct Diner').replace(/"/g, '""')}"`,
        s.amount.toFixed(2),
        (s.stateTax || 0).toFixed(2),
        (s.localTax || 0).toFixed(2),
        `"${s.status}"`,
        `"${(s.paymentMethod || 'Square POS').replace(/"/g, '""')}"`,
        `"${s.date || ''}"`
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `sales_ledger_${timeframe}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportShiftsOnlyCsv = () => {
    if (!metrics) return;
    const lines = [
      'Shift ID,Date,Time Slot,Operating Hours,Venue Location,Truck Vendor,Daily Fee ($),Status',
      ...metrics.shifts.recentShifts.map(sh => [
        `"${sh.id}"`,
        `"${sh.date}"`,
        `"${(sh.timeSlot || 'Lunch').replace(/"/g, '""')}"`,
        `"${sh.startTime || '11:00 AM'} - ${sh.endTime || '2:30 PM'}"`,
        `"${(sh.locationName || 'Venue Lot').replace(/"/g, '""')}"`,
        `"${(sh.truckName || 'Assigned Vendor').replace(/"/g, '""')}"`,
        (sh.fee || 0).toFixed(2),
        `"${sh.status}"`
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `shifts_schedule_${timeframe}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportReviewsOnlyCsv = () => {
    if (!metrics) return;
    const lines = [
      'Review ID,Author Name,Truck Vendor,Rating (1-5),Verified Diner,Source,Comment',
      ...metrics.reviews.recentReviews.map(r => [
        `"${r.id}"`,
        `"${(r.authorName || 'Verified Diner').replace(/"/g, '""')}"`,
        `"${(r.truckName || 'Gourmet Truck').replace(/"/g, '""')}"`,
        r.rating,
        r.isVerified ? 'Yes' : 'No',
        `"${r.source || 'local'}"`,
        `"${(r.comment || '').replace(/"/g, '""')}"`
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `customer_reviews_${timeframe}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };


  return (
    <div className={`space-y-6 ${embedded ? '' : 'p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto'}`}>
      
      {errorAlert && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between gap-3 text-rose-800 text-xs font-medium shadow-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorAlert}</span>
          </div>
          <button
            onClick={() => setErrorAlert(null)}
            className="px-2.5 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Banner & Telemetry Header */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800 border border-indigo-200">
              <BarChart2 className="h-3.5 w-3.5 text-indigo-600" />
              Live Firestore Intelligence
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Real Database Sync
            </span>
            {lastRefreshedTime && (
              <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                Updated: {lastRefreshedTime}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Platform Analytics & Telemetry Engine
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl leading-relaxed">
            Real-time multi-stream aggregation across Firestore collections <code className="text-indigo-600 font-mono text-xs bg-indigo-50 px-1 py-0.5 rounded">'transactions'</code>, <code className="text-indigo-600 font-mono text-xs bg-indigo-50 px-1 py-0.5 rounded">'booking_requests'</code>, <code className="text-indigo-600 font-mono text-xs bg-indigo-50 px-1 py-0.5 rounded">'shift_schedules'</code>, <code className="text-indigo-600 font-mono text-xs bg-indigo-50 px-1 py-0.5 rounded">'owners'</code>, <code className="text-indigo-600 font-mono text-xs bg-indigo-50 px-1 py-0.5 rounded">'reviews'</code>, and <code className="text-indigo-600 font-mono text-xs bg-indigo-50 px-1 py-0.5 rounded">'visitor_sessions'</code>.
          </p>
        </div>

        {/* Timeframe & Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Timeframe selector */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-semibold">
            {(['7d', '30d', '90d', 'all'] as AnalyticsTimeframe[]).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  timeframe === tf ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tf === '7d' ? '7 Days' : tf === '30d' ? '30 Days' : tf === '90d' ? '90 Days' : 'All-Time'}
              </button>
            ))}
          </div>

          {/* Refresh Button */}
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing || isLoadingMetrics}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing || isLoadingMetrics ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Syncing...' : 'Refresh Telemetry'}</span>
          </button>

          {/* Export Aggregated CSV */}
          <button
            onClick={handleExportAggregatedMetricsCsv}
            disabled={!metrics || isLoadingMetrics}
            title="Download CSV report of aggregated metrics across sales, shifts, reviews, and users"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs hover:shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Aggregated CSV</span>
          </button>
        </div>
      </div>

      {/* Main KPI Strip - Hooked into Firestore Aggregates */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* KPI 1: Gross Sales */}
        <div className="p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Gross Invoiced</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-1.5 font-mono">
            {isLoadingMetrics ? '...' : `$${(metrics?.sales.totalInvoiced || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </div>
          <span className="text-[11px] font-semibold text-emerald-600 inline-flex items-center gap-0.5 mt-0.5">
            <ArrowUpRight className="h-3 w-3" /> Net: ${(metrics?.sales.totalRevenueCollected || 0).toLocaleString()}
          </span>
        </div>

        {/* KPI 2: Sales Tax Collected */}
        <div className="p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>WA DOR Sales Tax</span>
            <Shield className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-1.5 font-mono">
            {isLoadingMetrics ? '...' : `$${((metrics?.sales.stateSalesTaxCollected || 0) + (metrics?.sales.localSalesTaxCollected || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </div>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            State 6.5%: ${(metrics?.sales.stateSalesTaxCollected || 0).toFixed(0)}
          </span>
        </div>

        {/* KPI 3: Total Shifts */}
        <div className="p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Shifts</span>
            <Calendar className="h-4 w-4 text-sky-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-1.5">
            {isLoadingMetrics ? '...' : (metrics?.shifts.totalShifts || 0).toLocaleString()}
          </div>
          <span className="text-[11px] font-semibold text-sky-600 inline-flex items-center gap-0.5 mt-0.5">
            <CheckCircle className="h-3 w-3" /> {metrics?.shifts.confirmedShifts || 0} Confirmed
          </span>
        </div>

        {/* KPI 4: Registered Users */}
        <div className="p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Active Users</span>
            <Users className="h-4 w-4 text-purple-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-1.5">
            {isLoadingMetrics ? '...' : (metrics?.users.totalUsers || 0).toLocaleString()}
          </div>
          <span className="text-[11px] font-semibold text-purple-600 inline-flex items-center gap-0.5 mt-0.5">
            <ShieldCheck className="h-3 w-3" /> {metrics?.users.verifiedUsersCount || 0} Verified
          </span>
        </div>

        {/* KPI 5: Customer Reviews */}
        <div className="p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Platform Rating</span>
            <Star className="h-4 w-4 text-amber-500 fill-amber-400" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-1.5 flex items-center gap-1">
            <span>{isLoadingMetrics ? '...' : (metrics?.reviews.averageRating ?? 0).toFixed(1)}</span>
            <span className="text-xs font-normal text-slate-400">/ 5.0</span>
          </div>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            {metrics?.reviews.totalReviews || 0} total reviews
          </span>
        </div>

        {/* KPI 6: Average Ticket Size */}
        <div className="p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Avg Order Ticket</span>
            <ShoppingBag className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-1.5 font-mono">
            {isLoadingMetrics ? '...' : `$${(metrics?.sales.averageTicketSize || 0).toFixed(2)}`}
          </div>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            {metrics?.sales.paidSalesCount || 0} paid orders
          </span>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-xs">
        <nav className="flex space-x-2 overflow-x-auto">
          <button
            onClick={() => setActiveMainTab('overview')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeMainTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BarChart2 className="h-4 w-4" />
            <span>Platform Overview</span>
          </button>

          <button
            onClick={() => setActiveMainTab('sales')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeMainTab === 'sales'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <DollarSign className="h-4 w-4" />
            <span>Sales & Revenue Ledger ({metrics?.sales.recentSales.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveMainTab('shifts')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeMainTab === 'shifts'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Calendar className="h-4 w-4" />
            <span>Shifts & Spots ({metrics?.shifts.totalShifts || 0})</span>
          </button>

          <button
            onClick={() => setActiveMainTab('users')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeMainTab === 'users'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>User Accounts & Growth ({metrics?.users.totalUsers || 0})</span>
          </button>

          <button
            onClick={() => setActiveMainTab('reviews')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeMainTab === 'reviews'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Star className="h-4 w-4" />
            <span>Customer Reviews ({metrics?.reviews.totalReviews || 0})</span>
          </button>

          <button
            onClick={() => setActiveMainTab('traffic')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeMainTab === 'traffic'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Globe className="h-4 w-4" />
            <span>Web Traffic &amp; Site Visits (Recharts)</span>
          </button>

          <button
            onClick={() => setActiveMainTab('seo')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              activeMainTab === 'seo'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Globe className="h-4 w-4" />
            <span>Programmatic SEO &amp; Indexing</span>
          </button>
        </nav>
      </div>

      {/* TAB 1: PLATFORM OVERVIEW */}
      {activeMainTab === 'overview' && (
        <div className="space-y-6">
          {/* Revenue & Shift Trends Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Sales Volume Time Series */}
            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                    Gross Sales &amp; Revenue Stream ({timeframe})
                  </h3>
                  <p className="text-xs text-slate-500">Live transaction volume aggregated from Firestore sales &amp; invoices.</p>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  ${(metrics?.sales.totalRevenueCollected || 0).toLocaleString()} Collected
                </span>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics?.sales.revenueTimeSeries || []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorSalesRev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} tickFormatter={(val) => `$${val}`} />
                    <Tooltip content={<CustomMetricTooltip />} />
                    <Area 
                      type="monotone" 
                      dataKey="revenue" 
                      name="Sales Revenue ($)" 
                      stroke="#10b981" 
                      strokeWidth={2.5}
                      fillOpacity={1} 
                      fill="url(#colorSalesRev)" 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* User Role Breakdown Donut */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-purple-600" />
                  User Role Distribution
                </h3>
                <span className="text-xs text-slate-400">{metrics?.users.totalUsers || 0} Total</span>
              </div>

              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={metrics?.users.roleBreakdown || []}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="count"
                      nameKey="label"
                    >
                      {(metrics?.users.roleBreakdown || []).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 pt-1">
                {(metrics?.users.roleBreakdown || []).map((rb, idx) => (
                  <div key={rb.role} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                      {rb.label}
                    </span>
                    <span className="font-bold text-slate-900 font-mono">{rb.count} ({rb.percentage}%)</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RECHARTS: LIVE SITE VISITOR MULTI-METRIC AREA TRENDS & GEOGRAPHIC SOURCE DONUT */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Multi-Metric Area Chart */}
            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-indigo-600" />
                    Site Visitors &amp; Engagement Trajectory ({timeframe})
                  </h3>
                  <p className="text-xs text-slate-500">Multi-metric Recharts telemetry curves from verified sessions.</p>
                </div>

                {/* Metric Selector Pills */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  {[
                    { key: 'all', label: 'Overview' },
                    { key: 'visits', label: 'Visits' },
                    { key: 'unique', label: 'Unique' },
                    { key: 'pageviews', label: 'Pages' },
                    { key: 'maps', label: 'Maps API' }
                  ].map(m => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setTrafficMetricToggle(m.key as any)}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        trafficMetricToggle === m.key
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={visitorTimeSeriesData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorVisits" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0}/>
                      </linearGradient>
                      <linearGradient id="colorUnique" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                      </linearGradient>
                      <linearGradient id="colorPages" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0}/>
                      </linearGradient>
                      <linearGradient id="colorMaps" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <Tooltip content={<CustomMetricTooltip />} />
                    
                    {(trafficMetricToggle === 'all' || trafficMetricToggle === 'visits') && (
                      <Area 
                        type="monotone" 
                        dataKey="visits" 
                        name="Total Visits" 
                        stroke="#6366f1" 
                        strokeWidth={2.5}
                        fillOpacity={1} 
                        fill="url(#colorVisits)" 
                      />
                    )}
                    {(trafficMetricToggle === 'all' || trafficMetricToggle === 'unique') && (
                      <Area 
                        type="monotone" 
                        dataKey="uniqueVisitors" 
                        name="Unique Visitors" 
                        stroke="#10b981" 
                        strokeWidth={2}
                        fillOpacity={1} 
                        fill="url(#colorUnique)" 
                      />
                    )}
                    {(trafficMetricToggle === 'all' || trafficMetricToggle === 'pageviews') && (
                      <Area 
                        type="monotone" 
                        dataKey="pageViews" 
                        name="Page Views" 
                        stroke="#06b6d4" 
                        strokeWidth={1.5}
                        fillOpacity={1} 
                        fill="url(#colorPages)" 
                      />
                    )}
                    {(trafficMetricToggle === 'all' || trafficMetricToggle === 'maps') && (
                      <Area 
                        type="monotone" 
                        dataKey="mapsCalls" 
                        name="Maps API Calls" 
                        stroke="#f59e0b" 
                        strokeWidth={2}
                        fillOpacity={1} 
                        fill="url(#colorMaps)" 
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Geographic & Acquisition Donut Chart */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-600" />
                  Acquisition Sources Donut
                </h3>
                <span className="text-xs text-slate-400 font-mono">{visitorSessions.length} Visits</span>
              </div>

              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={geoSourceDonutData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                      nameKey="name"
                    >
                      {geoSourceDonutData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 pt-1">
                {geoSourceDonutData.map((src) => (
                  <div key={src.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: src.color }} />
                      {src.name}
                    </span>
                    <span className="font-bold text-slate-900 font-mono">{src.value} ({src.percentage}%)</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RECHARTS: PEAK-HOUR VISITOR DENSITY BAR CHART */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-purple-600" />
                  Peak-Hour Food Truck Visitor Heatmap (24-Hour Recharts Distribution)
                </h3>
                <p className="text-xs text-slate-500">Highlights lunch rush hours (11 AM – 2 PM) and dinner rushes (5 PM – 8 PM).</p>
              </div>
              <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200">
                24-Hour Hourly Telemetry
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={peakHourVisitData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="hour" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="visits" name="Visits Count" radius={[4, 4, 0, 0]}>
                    {peakHourVisitData.map((entry, index) => (
                      <Cell key={`bar-${index}`} fill={entry.isPeak ? '#8b5cf6' : '#c4b5fd'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Shifts Time Slot & Reviews Histogram */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Shifts Peak Time Slots */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-600" />
                  Peak Shift Spot Occupancy
                </h3>
                <span className="text-xs text-slate-400">By Operating Time Slot</span>
              </div>

              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics?.shifts.timeSlotDistribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="slot" stroke="#94a3b8" fontSize={10} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Shifts Count" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Customer Rating Stars Distribution */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                  Customer Rating Distribution
                </h3>
                <span className="text-xs font-bold text-slate-800">Avg {(metrics?.reviews.averageRating ?? 0).toFixed(1)} ★</span>
              </div>

              <div className="space-y-2.5 pt-2">
                {(metrics?.reviews.ratingBreakdown || []).map((rb) => (
                  <div key={rb.stars} className="flex items-center gap-3 text-xs">
                    <span className="w-12 font-bold text-slate-700 flex items-center gap-1">
                      {rb.stars} <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                    </span>
                    <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-amber-400 rounded-full transition-all duration-500"
                        style={{ width: `${rb.percentage}%` }}
                      />
                    </div>
                    <span className="w-16 text-right font-mono font-bold text-slate-700">
                      {rb.count} ({rb.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Calendar-Based Shift Traffic Heatmap Widget */}
          <ShiftCalendarHeatmapWidget shifts={metrics?.shifts.recentShifts || []} />
        </div>
      )}

      {/* TAB 1.5: WEB TRAFFIC & SITE VISITOR ANALYTICS (RECHARTS) */}
      {activeMainTab === 'traffic' && (
        <div className="space-y-6">
          {/* Traffic Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                <span>Total Site Visits</span>
                <Activity className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {visitorSessions.length.toLocaleString()}
              </div>
              <span className="text-[11px] text-emerald-600 font-bold inline-flex items-center gap-1">
                <ArrowUpRight className="w-3.5 h-3.5" />
                {visitorSessions.filter(s => !s.isBot).length} Human Visits
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                <span>Unique Foodies</span>
                <Users className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {new Set(visitorSessions.map(s => s.visitorToken || s.sessionId)).size.toLocaleString()}
              </div>
              <span className="text-[11px] text-slate-500">
                Avg {visitorSessions.length > 0 ? (visitorSessions.reduce((acc, s) => acc + (s.pageViewCount || 1), 0) / visitorSessions.length).toFixed(1) : 1} views / visit
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                <span>Route Page Views</span>
                <Eye className="h-4 w-4 text-cyan-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {visitorSessions.reduce((acc, s) => acc + (s.pageViewCount || s.pageViews?.length || 1), 0).toLocaleString()}
              </div>
              <span className="text-[11px] text-slate-500">
                Avg Dwell: {visitorSessions.length > 0 ? Math.round(visitorSessions.reduce((acc, s) => acc + (s.totalDwellTimeSeconds || 0), 0) / visitorSessions.length) : 0}s
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                <span>Maps API Pulls</span>
                <MapPin className="h-4 w-4 text-amber-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-amber-600">
                {visitorSessions.reduce((acc, s) => acc + (s.mapsApiCallCount || 0), 0).toLocaleString()}
              </div>
              <span className="text-[11px] text-amber-700 font-medium">
                Est. Cost: ${(visitorSessions.reduce((acc, s) => acc + (s.mapsApiCallCount || 0), 0) * 0.007).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Recharts Multi-Metric Area Trend Curve */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-indigo-600" />
                  Site Visitor &amp; Engagement Time Series (Recharts AreaChart)
                </h3>
                <p className="text-xs text-slate-500">Continuous telemetry of platform visits and interactions over ({timeframe}).</p>
              </div>

              {/* Metric Selector Pills */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                {[
                  { key: 'all', label: 'All Curves' },
                  { key: 'visits', label: 'Visits' },
                  { key: 'unique', label: 'Unique' },
                  { key: 'pageviews', label: 'Page Views' },
                  { key: 'maps', label: 'Maps API' }
                ].map(m => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setTrafficMetricToggle(m.key as any)}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      trafficMetricToggle === m.key
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={visitorTimeSeriesData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorVisitsT" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="colorUniqueT" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="colorPagesT" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="colorMapsT" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <Tooltip content={<CustomMetricTooltip />} />
                  <Legend />
                  
                  {(trafficMetricToggle === 'all' || trafficMetricToggle === 'visits') && (
                    <Area 
                      type="monotone" 
                      dataKey="visits" 
                      name="Total Visits" 
                      stroke="#6366f1" 
                      strokeWidth={3}
                      fillOpacity={1} 
                      fill="url(#colorVisitsT)" 
                    />
                  )}
                  {(trafficMetricToggle === 'all' || trafficMetricToggle === 'unique') && (
                    <Area 
                      type="monotone" 
                      dataKey="uniqueVisitors" 
                      name="Unique Visitors" 
                      stroke="#10b981" 
                      strokeWidth={2}
                      fillOpacity={1} 
                      fill="url(#colorUniqueT)" 
                    />
                  )}
                  {(trafficMetricToggle === 'all' || trafficMetricToggle === 'pageviews') && (
                    <Area 
                      type="monotone" 
                      dataKey="pageViews" 
                      name="Page Views" 
                      stroke="#06b6d4" 
                      strokeWidth={2}
                      fillOpacity={1} 
                      fill="url(#colorPagesT)" 
                    />
                  )}
                  {(trafficMetricToggle === 'all' || trafficMetricToggle === 'maps') && (
                    <Area 
                      type="monotone" 
                      dataKey="mapsCalls" 
                      name="Maps API Calls" 
                      stroke="#f59e0b" 
                      strokeWidth={2.5}
                      fillOpacity={1} 
                      fill="url(#colorMapsT)" 
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Peak-Hour Recharts Heatmap & Donut Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Peak-Hour Recharts Bar Chart */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-purple-600" />
                    24-Hour Peak Visitor Heatmap
                  </h3>
                  <p className="text-xs text-slate-500">Distribution of platform requests by hour of day.</p>
                </div>
                <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200">
                  Lunch &amp; Dinner Rushes
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={peakHourVisitData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="hour" stroke="#94a3b8" fontSize={9} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="visits" name="Visits Count" radius={[4, 4, 0, 0]}>
                      {peakHourVisitData.map((entry, index) => (
                        <Cell key={`bar-${index}`} fill={entry.isPeak ? '#8b5cf6' : '#c4b5fd'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Geographic Acquisition Sources Donut */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-indigo-600" />
                    Acquisition &amp; Referrer Sources Donut
                  </h3>
                  <p className="text-xs text-slate-500">Breakdown of customer acquisition entry points.</p>
                </div>
                <span className="text-xs font-mono text-slate-400 font-bold">{visitorSessions.length} total</span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={geoSourceDonutData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={5}
                      dataKey="value"
                      nameKey="name"
                    >
                      {geoSourceDonutData.map((entry, index) => (
                        <Cell key={`donut-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* UTM Campaign & Ad Spend Attribution Telemetry */}
          <UtmAttributionAnalytics />
        </div>
      )}

      {/* TAB 2: SALES & REVENUE LEDGER */}
      {activeMainTab === 'sales' && (
        <div className="space-y-6">
          {/* Sales Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search truck, client, or payment..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Status:</span>
              <select
                value={selectedSalesStatus}
                onChange={(e) => setSelectedSalesStatus(e.target.value)}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="All">All Statuses</option>
                <option value="paid">Paid & Completed</option>
                <option value="pending">Pending</option>
                <option value="void">Void / Refunded</option>
              </select>

              <button
                onClick={handleExportSalesOnlyCsv}
                disabled={!metrics || isLoadingMetrics}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                title="Export Sales Ledger to CSV"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>Export Sales CSV</span>
              </button>
            </div>
          </div>

          {/* Sales Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="py-3.5 px-4">Transaction / Order</th>
                    <th className="py-3.5 px-3">Vendor / Truck</th>
                    <th className="py-3.5 px-3">Client / Source</th>
                    <th className="py-3.5 px-3 text-right">Gross Amount</th>
                    <th className="py-3.5 px-3 text-right">WA State Tax (6.5%)</th>
                    <th className="py-3.5 px-3 text-right">Local Tax</th>
                    <th className="py-3.5 px-3 text-center">Status</th>
                    <th className="py-3.5 px-3">Payment Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredSalesList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No sales transactions recorded matching current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredSalesList.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 font-mono">{sale.id.substring(0, 16)}</div>
                          <div className="text-[11px] text-slate-400">{sale.date || 'Direct POS'}</div>
                        </td>

                        <td className="py-3.5 px-3 font-semibold text-slate-800">
                          {sale.truckName || 'Gourmet Fleet'}
                        </td>

                        <td className="py-3.5 px-3 text-slate-600">
                          {sale.clientName || 'Direct Diner'}
                        </td>

                        <td className="py-3.5 px-3 text-right font-bold text-emerald-700 font-mono">
                          ${sale.amount.toFixed(2)}
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono text-slate-600">
                          ${(sale.stateTax || 0).toFixed(2)}
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono text-slate-600">
                          ${(sale.localTax || 0).toFixed(2)}
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            sale.status === 'completed' || sale.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : sale.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {sale.status}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-slate-500 font-medium">
                          {sale.paymentMethod || 'Square POS'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SHIFTS & SPOTS */}
      {activeMainTab === 'shifts' && (
        <div className="space-y-6">
          {/* Primary Calendar Heatmap Widget */}
          <ShiftCalendarHeatmapWidget shifts={metrics?.shifts.recentShifts || []} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Venue Locations */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-indigo-600" />
                Top Booked Locations & Venues
              </h3>
              <div className="space-y-2.5">
                {(metrics?.shifts.topLocations || []).map((loc) => (
                  <div key={loc.locationId} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl text-xs">
                    <div>
                      <span className="font-bold text-slate-900 block">{loc.locationName}</span>
                      <span className="text-slate-500 text-[11px]">{loc.count} total shifts scheduled</span>
                    </div>
                    <span className="font-extrabold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100">
                      {loc.percentage}% share
                    </span>
                  </div>
                ))}
              </div>
            </div>


            {/* Shift Day Distribution */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                Weekly Day-of-Week Shift Volume
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics?.shifts.shiftDayDistribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Shifts Count" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recent Shifts Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Recent Shift Bookings & Operational Spots</h3>
                <span className="text-xs text-slate-500">{metrics?.shifts.recentShifts.length || 0} active entries</span>
              </div>
              <button
                onClick={handleExportShiftsOnlyCsv}
                disabled={!metrics || isLoadingMetrics}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                title="Export Shifts Schedule to CSV"
              >
                <Download className="h-3.5 w-3.5 text-sky-600" />
                <span>Export Shifts CSV</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Date & Slot</th>
                    <th className="py-3 px-3">Location Venue</th>
                    <th className="py-3 px-3">Truck Vendor</th>
                    <th className="py-3 px-3">Hours</th>
                    <th className="py-3 px-3 text-right">Daily Fee</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {(metrics?.shifts.recentShifts || []).map((shift) => (
                    <tr key={shift.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <div>{shift.date}</div>
                        <span className="text-[11px] font-semibold text-indigo-600">{shift.timeSlot || 'Lunch'}</span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-800">{shift.locationName}</td>
                      <td className="py-3 px-3 text-slate-600">{shift.truckName || 'Assigned Vendor'}</td>
                      <td className="py-3 px-3 font-mono text-slate-500">{shift.startTime} – {shift.endTime}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">${(shift.fee || 0).toFixed(2)}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800">
                          {shift.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: USERS & GROWTH */}
      {activeMainTab === 'users' && (
        <div className="space-y-6">
          {/* User Growth Chart */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-purple-600" />
              Platform Account Growth History
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics?.users.growthHistory || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="total" name="Total User Accounts" stroke="#8b5cf6" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="newUsers" name="New Signups" stroke="#10b981" strokeWidth={1.5} dot={true} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* User Directory */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <h3 className="text-sm font-bold text-slate-900">Registered Platform Accounts</h3>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">Role:</span>
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700"
                >
                  <option value="All">All Roles</option>
                  <option value="super_admin">Master Admin</option>
                  <option value="location_admin">Location Admin</option>
                  <option value="truck_owner">Truck Owner</option>
                  <option value="foodie">Foodie</option>
                  <option value="subscriber">Subscriber</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">User Name</th>
                    <th className="py-3 px-3">Email Address</th>
                    <th className="py-3 px-3">Role Tier</th>
                    <th className="py-3 px-3 text-center">Verified Status</th>
                    <th className="py-3 px-4 text-right">PRO Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredUsersList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No registered accounts found matching the selected role filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUsersList.map((user) => (
                      <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">{user.name || 'Community Member'}</td>
                        <td className="py-3 px-3 font-mono text-slate-600">{user.email}</td>
                        <td className="py-3 px-3">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-800">
                            {user.role}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold text-[10px]">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Verified
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-purple-700">
                          {user.isPro ? '★ PRO Tier' : 'Standard'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: REVIEWS & FEEDBACK */}
      {activeMainTab === 'reviews' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Rating Summary Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                Diner Satisfaction Metric
              </h3>
              <div className="text-4xl font-extrabold text-slate-900 flex items-center gap-2">
                <span>{(metrics?.reviews.averageRating ?? 0).toFixed(1)}</span>
                <div className="flex text-amber-400 text-lg">
                  {'★'.repeat(Math.round(metrics?.reviews.averageRating ?? 0))}
                  {'☆'.repeat(5 - Math.round(metrics?.reviews.averageRating ?? 0))}
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Aggregated from {metrics?.reviews.totalReviews || 0} reviews ({metrics?.reviews.verifiedCustomerPct ?? 0}% verified diners).
              </p>
            </div>

            {/* Source Breakdown */}
            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Review Source Integration</h3>
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-xs text-slate-500 font-medium">Google Maps Synced</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{metrics?.reviews.googleMapsReviewsCount || 0}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-xs text-slate-500 font-medium">Direct Platform Diners</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{metrics?.reviews.localReviewsCount || 0}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Reviews Header & Feed */}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Diner Feedback & Reviews</h3>
            <button
              onClick={handleExportReviewsOnlyCsv}
              disabled={!metrics || isLoadingMetrics}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              title="Export Customer Reviews to CSV"
            >
              <Download className="h-3.5 w-3.5 text-amber-600" />
              <span>Export Reviews CSV</span>
            </button>
          </div>

          <div className="space-y-3">
            {(metrics?.reviews.recentReviews || []).length === 0 ? (
              <div className="p-8 bg-white border border-slate-200 rounded-2xl text-center text-xs text-slate-400">
                No customer reviews recorded in Firestore yet.
              </div>
            ) : (
              (metrics?.reviews.recentReviews || []).map((rev) => (
                <div key={rev.id} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-xs">{rev.authorName}</span>
                      {rev.truckName && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {rev.truckName}
                        </span>
                      )}
                      {rev.isVerified && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Verified Diner
                        </span>
                      )}
                    </div>
                    <div className="flex text-amber-400 text-xs font-bold">
                      {'★'.repeat(Math.round(rev.rating))}
                      {'☆'.repeat(5 - Math.round(rev.rating))}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    "{rev.comment || 'Verified rating submitted.'}"
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 6: PROGRAMMATIC SEO & SEARCH CONSOLE */}
      {activeMainTab === 'seo' && (
        <div className="space-y-6">
          {/* SEO Sub-Tab Buttons & Ping Control */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex space-x-2 overflow-x-auto">
              <button
                onClick={() => setSeoTab('keywords')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  seoTab === 'keywords' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Keyword Rankings ({filteredKeywords.length})
              </button>
              <button
                onClick={() => setSeoTab('volume')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  seoTab === 'volume' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                SERP Trends
              </button>
              <button
                onClick={() => setSeoTab('landings')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  seoTab === 'landings' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Landing Patterns ({filteredLandingPages.length})
              </button>
              <button
                onClick={() => setSeoTab('live')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  seoTab === 'live' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Live Landings Stream ({liveEvents.length})
              </button>
            </div>

            <button
              onClick={handleTriggerSearchConsolePing}
              disabled={isPingingSearchConsole}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              <Zap className={`h-3.5 w-3.5 text-emerald-600 ${isPingingSearchConsole ? 'animate-pulse' : ''}`} />
              {isPingingSearchConsole ? 'Pinging Google...' : 'Ping Search Console'}
            </button>
          </div>

          {lastPingStatus && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="font-medium">{lastPingStatus}</span>
            </div>
          )}

          {/* SEO Keywords View */}
          {seoTab === 'keywords' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Programmatic Target Keywords & Live Route Traffic</h3>
                  <p className="text-xs text-slate-500">Metrics computed directly from Firestore visitor sessions, UTM campaigns, and catering RFP inquiries.</p>
                </div>
                <button
                  onClick={() => seoAnalyticsService.exportKeywordsToCsv(filteredKeywords)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Export Keywords CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Target Keyword</th>
                      <th className="py-3 px-3">City & County</th>
                      <th className="py-3 px-3">Target URL</th>
                      <th className="py-3 px-3 text-right">Route Pageviews</th>
                      <th className="py-3 px-3 text-right">Unique Visitors</th>
                      <th className="py-3 px-3 text-right">Pipeline Value</th>
                      <th className="py-3 px-4 text-right">Copy URL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredKeywords.map((k) => (
                      <tr key={k.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">{k.keyword}</td>
                        <td className="py-3 px-3 text-slate-600">{k.city}, {k.county}</td>
                        <td className="py-3 px-3 font-mono text-[11px] text-indigo-600">{k.targetUrl}</td>
                        <td className="py-3 px-3 text-right font-mono font-medium">{k.impressions.toLocaleString()}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">{k.clicks.toLocaleString()}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">${k.estimatedValue.toLocaleString()}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleCopy(k.targetUrl)}
                            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                          >
                            {copiedUrl === k.targetUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SEO Volume & Trends View */}
          {seoTab === 'volume' && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Live Route Pageviews, Visitor Clicks & Catering Inquiries Over Time</h3>
                  <p className="text-xs text-slate-500">Aggregated from real Firestore visitor sessions and catering RFP submissions.</p>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                    <Tooltip />
                    <Area type="monotone" dataKey="impressions" name="Route Pageviews" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="clicks" name="Unique Sessions" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="inquiries" name="Catering Inquiries" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.25} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* SEO Landing Pages */}
          {seoTab === 'landings' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Programmatic City Landing Pages (/catering/:city)</h3>
                  <p className="text-xs text-slate-500">Real-time route pageviews, unique visitors, and RFP inquiries generated per Washington city.</p>
                </div>
                <button
                  onClick={() => seoAnalyticsService.exportLandingPagesToCsv(filteredLandingPages)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Export Landing Pages CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Programmatic Page</th>
                      <th className="py-3 px-3">County</th>
                      <th className="py-3 px-3 text-right">Pageviews</th>
                      <th className="py-3 px-3 text-right">Unique Visitors</th>
                      <th className="py-3 px-3 text-right">RFPs Generated</th>
                      <th className="py-3 px-3 text-right">Pipeline Value</th>
                      <th className="py-3 px-4 text-right">Preview</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredLandingPages.map((p) => (
                      <tr key={p.path} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          <div>{p.cityName}, WA</div>
                          <span className="text-[11px] font-mono text-indigo-600">{p.path}</span>
                        </td>
                        <td className="py-3 px-3 text-slate-600">{p.county}</td>
                        <td className="py-3 px-3 text-right font-mono font-medium">{p.pageviews.toLocaleString()}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-700">{p.uniqueVisitors.toLocaleString()}</td>
                        <td className="py-3 px-3 text-right font-bold text-indigo-700">{p.inquiriesGenerated}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">${p.pipelineValue.toLocaleString()}</td>
                        <td className="py-3 px-4 text-right">
                          <Link to={p.path} className="text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-1">
                            Visit <ArrowRight className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SEO Live Stream */}
          {seoTab === 'live' && (
            <div className="space-y-3">
              {liveEvents.length === 0 ? (
                <div className="p-8 bg-white border border-slate-200 rounded-2xl text-center text-xs text-slate-400">
                  No live city landing events recorded in the selected timeframe.
                </div>
              ) : (
                liveEvents.map((ev) => (
                  <div key={ev.id} className="p-3.5 bg-white border border-slate-200 rounded-xl text-xs flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900">{ev.cityName}, WA</span>
                      <span className="text-slate-500 font-mono text-[11px] ml-2">{ev.pagePath}</span>
                      <span className="text-slate-400 block text-[11px] mt-0.5">{ev.queryKeyword} • {ev.referrer} • {ev.device}</span>
                    </div>
                    <span className="text-slate-400 font-mono text-[11px]">{ev.timestamp}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
