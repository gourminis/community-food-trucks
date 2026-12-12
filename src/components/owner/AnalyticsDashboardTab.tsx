import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  TrendingUp, 
  Users, 
  DollarSign, 
  Clock, 
  Calendar, 
  ArrowUpRight, 
  ArrowDownRight, 
  Award, 
  Download, 
  Utensils, 
  BarChart2, 
  Zap, 
  Eye, 
  Filter,
  Lock,
  Sparkles,
  RefreshCw,
  Share2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  Star,
  MapPin,
  FileText,
  Copy,
  Check,
  TrendingDown,
  Layers,
  ArrowRight
} from 'lucide-react';
import { useProMembership } from '../../hooks/useProMembership';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  PieChart, 
  Pie, 
  Cell, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { Truck } from '../../types';
import { 
  analyticsAggregationService, 
  RealTruckAnalytics, 
  AnalyticsTimeframe 
} from '../../services/analyticsAggregationService';
import { truckService } from '../../services/truckService';
import { ShiftCalendarHeatmapWidget } from '../admin/ShiftCalendarHeatmapWidget';

interface AnalyticsDashboardTabProps {
  truck: Truck;
  subscribersCount?: number;
  onNavigateTab?: (tabName: string) => void;
}

// Custom Tooltip formatter for currency and numbers
const CustomAnalyticsTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-800 text-xs space-y-1 z-50">
        <p className="font-bold text-slate-300">{label}</p>
        {payload.map((entry: any, index: number) => {
          const isCurrency = entry.name?.toLowerCase().includes('revenue') || 
                             entry.name?.toLowerCase().includes('catering') || 
                             entry.name?.toLowerCase().includes('$');
          const displayVal = typeof entry.value === 'number'
            ? (isCurrency ? `$${entry.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : entry.value)
            : entry.value;

          return (
            <p key={`item-${index}`} style={{ color: entry.color }} className="font-semibold flex items-center justify-between gap-4">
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

export function AnalyticsDashboardTab({ truck, subscribersCount, onNavigateTab }: AnalyticsDashboardTabProps) {
  // PRO Membership Gate (React Hooks rule: place all hooks at top before early returns)
  const { hasAccess, isPro, toggleFlag, toggleProSubscription } = useProMembership(truck.ownerId);
  const isAnalyticsUnlocked = hasAccess('advancedAnalytics');

  const [isActivatingPro, setIsActivatingPro] = useState(false);
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('30d');
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'sales' | 'shifts' | 'subscribers' | 'reviews'>('overview');
  const [chartMetric, setChartMetric] = useState<'revenue' | 'orders'>('revenue');

  // Multi-truck awareness state
  const [ownerTrucks, setOwnerTrucks] = useState<Truck[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>(truck.id);

  // Real telemetry state
  const [analyticsData, setAnalyticsData] = useState<RealTruckAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Load owner trucks for switcher
  useEffect(() => {
    let isMounted = true;
    const loadTrucks = async () => {
      if (!truck.ownerId) return;
      try {
        const list = await truckService.getTrucksByOwner(truck.ownerId);
        if (isMounted && list.length > 0) {
          setOwnerTrucks(list);
        }
      } catch (err) {
        console.warn('Could not load owner trucks list:', err);
      }
    };
    loadTrucks();
    return () => { isMounted = false; };
  }, [truck.ownerId]);

  // Main data fetch function
  const fetchTelemetry = useCallback(async (selectedId: string, tf: AnalyticsTimeframe, isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      let data: RealTruckAnalytics;
      if (selectedId === 'all-consolidated' && ownerTrucks.length > 1) {
        data = await analyticsAggregationService.calculateConsolidatedAnalytics(ownerTrucks, tf);
      } else {
        const targetTruck = ownerTrucks.find(t => t.id === selectedId) || truck;
        data = await analyticsAggregationService.calculateTruckAnalytics(targetTruck, tf);
      }
      setAnalyticsData(data);
    } catch (err) {
      console.error('Failed to compute truck analytics telemetry:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [ownerTrucks, truck]);

  // Initial mount and filter change fetch
  useEffect(() => {
    fetchTelemetry(selectedTruckId, timeframe, false);
  }, [fetchTelemetry, selectedTruckId, timeframe]);

  // Handle truck selector change
  const handleTruckSelect = (newId: string) => {
    setSelectedTruckId(newId);
  };

  // Handle manual refresh
  const handleManualRefresh = () => {
    fetchTelemetry(selectedTruckId, timeframe, true);
  };

  // Copy shareable public truck link
  const handleCopyShareLink = () => {
    const origin = window.location.origin;
    const url = `${origin}/trucks/${truck.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    });
  };

  // Real CSV Export from authentic data
  const handleExportReport = () => {
    if (!analyticsData) return;

    const rows: string[][] = [
      ['=== FOOD TRUCK PERFORMANCE TELEMETRY REPORT ==='],
      ['Truck Name', analyticsData.truckName],
      ['Truck ID', analyticsData.truckId],
      ['Timeframe', analyticsData.timeframe],
      ['Generated At', new Date().toISOString()],
      ['Last Freshness Timestamp', analyticsData.lastRefreshedAt],
      [],
      ['=== 1. SALES & REVENUE SUMMARY ==='],
      ['Gross Invoiced ($)', analyticsData.sales.totalInvoiced.toFixed(2)],
      ['Revenue Collected ($)', analyticsData.sales.totalRevenueCollected.toFixed(2)],
      ['Outstanding Receivables ($)', analyticsData.sales.outstandingReceivables.toFixed(2)],
      ['Average Ticket Size ($)', analyticsData.sales.averageTicketSize.toFixed(2)],
      ['Paid Invoices Count', String(analyticsData.sales.paidInvoicesCount)],
      ['Pending Invoices Count', String(analyticsData.sales.pendingInvoicesCount)],
      ['WA State Sales Tax Collected (6.5%) ($)', analyticsData.sales.stateSalesTaxCollected.toFixed(2)],
      ['Local Sales Tax Collected ($)', analyticsData.sales.localSalesTaxCollected.toFixed(2)],
      ['Pipeline Value ($)', analyticsData.sales.pipelineValue.toFixed(2)],
      ['Bid Win Rate (%)', `${analyticsData.sales.bidWinRatePct}%`],
      [],
      ['=== 2. SHIFTS & SPOT OCCUPANCY ==='],
      ['Total Shifts Booked', String(analyticsData.shifts.totalBookings)],
      ['Confirmed Shifts', String(analyticsData.shifts.confirmedShifts)],
      ['Pending Approval Shifts', String(analyticsData.shifts.pendingApprovalShifts)],
      ['Completed Shifts', String(analyticsData.shifts.completedPastShifts)],
      ['Upcoming Shifts', String(analyticsData.shifts.upcomingShiftsCount)],
      [],
      ['=== 3. AUDIENCE & SUBSCRIBERS ==='],
      ['Active SMS / Email Followers', String(analyticsData.subscribers.activeSubscribersCount)],
      ['Total Subscriptions Recorded', String(analyticsData.subscribers.totalSubscribersCount)],
      ['Location Drop Alerts Opt-in', String(analyticsData.subscribers.notifyOnLocationUpdateCount)],
      ['30-Day Growth Rate (%)', `${analyticsData.subscribers.growthRate30DaysPct}%`],
      [],
      ['=== 4. REPUTATION & REVIEWS ==='],
      ['Overall Average Rating', `${analyticsData.reviews.averageRating} / 5.0`],
      ['Total Reviews Count', String(analyticsData.reviews.totalReviews)],
      ['Google Maps Reviews', String(analyticsData.reviews.googleMapsReviewsCount)],
      ['On-Platform Verified Reviews', String(analyticsData.reviews.localReviewsCount)],
      [],
      ['=== 5. RECENT INVOICES LOG ==='],
      ['Invoice #', 'Client', 'Event Date', 'Amount ($)', 'Status']
    ];

    analyticsData.sales.recentInvoices.forEach(inv => {
      rows.push([
        inv.invoiceNumber || inv.id,
        inv.clientName || 'Private Client',
        inv.eventDate || 'N/A',
        String(inv.totalAmount || 0),
        inv.status
      ]);
    });

    rows.push([]);
    rows.push(['=== 6. TOP SHIFT LOCATIONS ===']);
    rows.push(['Location Name', 'Shifts Count', 'Share (%)']);
    analyticsData.shifts.topLocations.forEach(loc => {
      rows.push([loc.locationName, String(loc.count), `${loc.percentage}%`]);
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${analyticsData.truckName.replace(/\s+/g, '_')}_Real_Telemetry_${analyticsData.timeframe}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleActivatePro = async () => {
    setIsActivatingPro(true);
    try {
      if (!isPro) {
        await toggleProSubscription(true);
      } else {
        await toggleFlag('advancedAnalytics', true);
      }
    } catch (err) {
      console.error('Failed to activate PRO:', err);
    } finally {
      setIsActivatingPro(false);
    }
  };

  // If PRO Advanced Analytics is disabled, display clean interactive unlock banner
  if (!isAnalyticsUnlocked) {
    return (
      <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200 text-center max-w-2xl mx-auto shadow-sm space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto text-indigo-600 shadow-2xs">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-100 text-indigo-800">
            PRO Membership Feature Gate
          </span>
          <h3 className="text-2xl font-black text-slate-900">
            Advanced Analytics & Real-Data Telemetry
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Live revenue aggregation, shift occupancy metrics, subscriber growth velocity, and customer rating distributions across Washington State.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={handleActivatePro}
            disabled={isActivatingPro}
            className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isActivatingPro ? 'Updating Subscription...' : (isPro ? 'Enable Analytics Flag in PRO Portal' : 'Activate PRO Subscription ($0.00 Spot Fees & Analytics)')}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Banner & Control Bar */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-indigo-900/40 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Platform Telemetry
              </span>
              {analyticsData && (
                <span className="text-slate-400 text-xs font-mono">
                  Synced: {analyticsData.lastRefreshedAt}
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {analyticsData?.truckName || truck.name} Performance Dashboard
            </h2>

            <p className="text-slate-300 text-xs sm:text-sm max-w-2xl">
              Authentic business metrics aggregated directly from your catering invoices, booked shift calendars, notification subscriber base, and customer ratings.
            </p>
          </div>

          {/* Controls: Multi-Truck Switcher, Timeframe, Refresh & Export */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {/* Multi-Truck Switcher (if owner has multiple trucks) */}
            {ownerTrucks.length > 1 && (
              <div className="bg-slate-800/90 border border-slate-700 p-1 rounded-2xl flex items-center text-xs">
                <select
                  value={selectedTruckId}
                  onChange={(e) => handleTruckSelect(e.target.value)}
                  className="bg-transparent text-white font-bold text-xs px-3 py-1.5 rounded-xl outline-none cursor-pointer"
                >
                  <option value="all-consolidated" className="bg-slate-900 text-white">
                    📊 All Trucks ({ownerTrucks.length} Consolidated)
                  </option>
                  {ownerTrucks.map(t => (
                    <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                      🚚 {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Timeframe Selector */}
            <div className="bg-slate-800/80 p-1 rounded-2xl border border-slate-700/60 flex items-center text-xs font-bold">
              <button
                onClick={() => setTimeframe('7d')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  timeframe === '7d' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                }`}
              >
                7 Days
              </button>
              <button
                onClick={() => setTimeframe('30d')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  timeframe === '30d' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                }`}
              >
                30 Days
              </button>
              <button
                onClick={() => setTimeframe('all')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  timeframe === 'all' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                }`}
              >
                All-Time
              </button>
            </div>

            {/* Manual Refresh Button */}
            <button
              onClick={handleManualRefresh}
              disabled={isRefreshing || isLoading}
              title="Fetch fresh metrics from Firestore"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs rounded-2xl transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-indigo-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>

            {/* Export Real CSV */}
            <button
              onClick={handleExportReport}
              disabled={isLoading || !analyticsData}
              className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-2xl transition-all shadow-md active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-2 pt-6 mt-6 border-t border-slate-800/80 overflow-x-auto text-xs font-bold scrollbar-none">
          <button
            onClick={() => setActiveSubTab('overview')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
              activeSubTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
            }`}
          >
            <BarChart2 className="w-4 h-4" />
            <span>Telemetry Overview</span>
          </button>

          <button
            onClick={() => setActiveSubTab('sales')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
              activeSubTab === 'sales'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Sales & Invoicing ({analyticsData?.sales.paidInvoicesCount ?? 0})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('shifts')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
              activeSubTab === 'shifts'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Shifts & Spots ({analyticsData?.shifts.totalBookings ?? 0})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('subscribers')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
              activeSubTab === 'subscribers'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Followers ({analyticsData?.subscribers.activeSubscribersCount ?? 0})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('reviews')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
              activeSubTab === 'reviews'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
            }`}
          >
            <Star className="w-4 h-4" />
            <span>Reviews ({analyticsData?.reviews.totalReviews ?? 0})</span>
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-32 bg-slate-100 rounded-3xl border border-slate-200" />
            ))}
          </div>
          <div className="h-80 bg-slate-100 rounded-3xl border border-slate-200" />
        </div>
      ) : !analyticsData ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h3 className="text-lg font-bold text-slate-900">No Analytics Telemetry Found</h3>
          <p className="text-xs text-slate-500">We could not load metrics for this food truck unit.</p>
          <button
            onClick={handleManualRefresh}
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold"
          >
            Retry Fetch
          </button>
        </div>
      ) : (
        <>
          {/* OVERVIEW / KPI HIGHLIGHT CARDS GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Revenue Collected */}
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Revenue Collected</span>
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <DollarSign className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
                  ${analyticsData.sales.totalRevenueCollected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">
                    ${analyticsData.sales.totalInvoiced.toLocaleString()} invoiced
                  </span>
                  <span>·</span>
                  <span className="text-amber-600 font-medium">
                    ${analyticsData.sales.outstandingReceivables.toLocaleString()} due
                  </span>
                </div>
              </div>
            </div>

            {/* Average Ticket Size */}
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Avg Invoiced Order</span>
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Utensils className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
                  ${analyticsData.sales.averageTicketSize.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
                  <span>{analyticsData.sales.paidInvoicesCount} paid invoices</span>
                  <span>·</span>
                  <span>{analyticsData.sales.pendingInvoicesCount} pending</span>
                </div>
              </div>
            </div>

            {/* Shift Bookings */}
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Shift Bookings</span>
                <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
                  <Calendar className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
                  {analyticsData.shifts.totalBookings}
                </div>
                <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
                  <span className="text-emerald-600 font-semibold">{analyticsData.shifts.confirmedShifts} confirmed</span>
                  <span>·</span>
                  <span className="text-sky-600 font-semibold">{analyticsData.shifts.upcomingShiftsCount} upcoming</span>
                </div>
              </div>
            </div>

            {/* Subscribers & Reputation */}
            <div 
              onClick={() => onNavigateTab?.('followers')}
              className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3 hover:border-purple-300 hover:shadow-md transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider group-hover:text-purple-600 transition-colors">Followers & CRM</span>
                <div className="p-2 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition-colors">
                  <Users className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
                    {analyticsData.subscribers.activeSubscribersCount}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">followers</span>
                  {analyticsData.reviews.totalReviews > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-black text-amber-500 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                      ★ {analyticsData.reviews.averageRating}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between mt-1 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <span>{analyticsData.subscribers.notifyOnLocationUpdateCount} opt-in alerts</span>
                    <span>·</span>
                    <span>{analyticsData.reviews.totalReviews} reviews</span>
                  </div>
                  <span className="text-[11px] font-bold text-purple-600 group-hover:underline inline-flex items-center gap-0.5">
                    Open CRM →
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* TAB 1: OVERVIEW TAB CONTENT */}
          {activeSubTab === 'overview' && (
            <div className="space-y-8">
              {/* REVENUE TIME SERIES AREA CHART */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-indigo-600" />
                      <h3 className="text-lg font-black text-slate-900">Revenue & Order Velocity</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Daily invoice receipts and confirmed bookings for {timeframe === '7d' ? 'the past 7 days' : timeframe === '30d' ? 'the past 30 days' : 'all recorded time'}.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setChartMetric('revenue')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        chartMetric === 'revenue' 
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs font-black'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Revenue ($)
                    </button>
                    <button
                      onClick={() => setChartMetric('orders')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        chartMetric === 'orders' 
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs font-black'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Invoices Count
                    </button>
                  </div>
                </div>

                {analyticsData.sales.totalInvoiced === 0 ? (
                  /* Actionable Zero State for Revenue */
                  <div className="py-12 px-6 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
                    <DollarSign className="w-10 h-10 text-slate-400 mx-auto" />
                    <h4 className="text-base font-bold text-slate-800">$0.00 Invoiced in this Timeframe</h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      No invoices have been billed for this period. Create your first quote or convert a pending catering RFP into an invoice to start tracking revenue.
                    </p>
                    <div className="pt-2 flex items-center justify-center gap-3">
                      <button
                        onClick={() => onNavigateTab?.('catering')}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                      >
                        <span>Open Catering & Quotes</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analyticsData.sales.revenueTimeSeries} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorRealRevenue" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8}/>
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0.05}/>
                          </linearGradient>
                          <linearGradient id="colorRealOrders" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.05}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }} />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#64748b', fontSize: 11 }} 
                          tickFormatter={(val) => chartMetric === 'revenue' ? `$${val}` : val}
                        />
                        <Tooltip content={<CustomAnalyticsTooltip />} />
                        <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 600 }} />
                        
                        {chartMetric === 'revenue' ? (
                          <Area 
                            type="monotone" 
                            dataKey="revenue" 
                            name="Revenue Collected ($)" 
                            stroke="#6366f1" 
                            strokeWidth={3} 
                            fillOpacity={1} 
                            fill="url(#colorRealRevenue)" 
                          />
                        ) : (
                          <Area 
                            type="monotone" 
                            dataKey="orders" 
                            name="Paid Invoices Count" 
                            stroke="#10b981" 
                            strokeWidth={3} 
                            fillOpacity={1} 
                            fill="url(#colorRealOrders)" 
                          />
                        )}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* TWO COLUMN GRID: SHIFT UTILIZATION & TOP LOCATIONS */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Shift Time Slot & Day Distribution */}
                <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-6">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-5 w-5 text-amber-500" />
                        <h3 className="text-lg font-black text-slate-900">Shift Schedule Distribution</h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Breakdown of shifts by day of the week.
                      </p>
                    </div>
                  </div>

                  {analyticsData.shifts.totalBookings === 0 ? (
                    <div className="py-10 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
                      <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
                      <h4 className="text-sm font-bold text-slate-800">0 Shifts Booked</h4>
                      <p className="text-xs text-slate-500 max-w-xs mx-auto">
                        Reserve parking spots at office campuses and retail hubs to populate schedule telemetry.
                      </p>
                      <button
                        onClick={() => onNavigateTab?.('calendar')}
                        className="px-3.5 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Book a Shift Spot
                      </button>
                    </div>
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analyticsData.shifts.shiftDayDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                          <Tooltip content={<CustomAnalyticsTooltip />} />
                          <Bar dataKey="count" name="Booked Shifts" fill="#0284c7" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* Top Locations Ranking */}
                <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-6 flex flex-col justify-between">
                  <div className="pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-5 w-5 text-indigo-600" />
                      <h3 className="text-lg font-black text-slate-900">Top Service Locations</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Host hubs with the highest booking frequencies.
                    </p>
                  </div>

                  {analyticsData.shifts.topLocations.length === 0 ? (
                    <div className="py-10 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
                      <p className="text-xs text-slate-500">No location shift history recorded yet.</p>
                      <button
                        onClick={() => onNavigateTab?.('calendar')}
                        className="text-xs text-indigo-600 font-bold hover:underline cursor-pointer"
                      >
                        View Available Calendar Locations →
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 my-auto">
                      {analyticsData.shifts.topLocations.slice(0, 5).map((loc, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-slate-800 truncate max-w-[200px]">{loc.locationName}</span>
                            <span className="font-mono text-slate-600">{loc.count} shifts ({loc.percentage}%)</span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div 
                              className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                              style={{ width: `${Math.max(5, loc.percentage)}%` }} 
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>{analyticsData.shifts.topLocations.length} active service hubs</span>
                    <button
                      onClick={() => setActiveSubTab('shifts')}
                      className="font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                    >
                      <span>Detailed Shift Logs</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SALES & INVOICING DRILLDOWN */}
          {activeSubTab === 'sales' && (
            <div className="space-y-6">
              {/* Sales Deep-Dive Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-1">
                  <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">WA State Sales Tax (6.5%)</span>
                  <div className="text-2xl font-mono font-black text-slate-900">
                    ${analyticsData.sales.stateSalesTaxCollected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-slate-500">Segregated state tax receipts</p>
                </div>

                <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-1">
                  <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Local Jurisdiction Tax</span>
                  <div className="text-2xl font-mono font-black text-slate-900">
                    ${analyticsData.sales.localSalesTaxCollected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-slate-500">Municipal/county tax collected</p>
                </div>

                <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-1">
                  <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Active RFP Pipeline</span>
                  <div className="text-2xl font-mono font-black text-indigo-600">
                    ${analyticsData.sales.pipelineValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-slate-500">Win Rate: {analyticsData.sales.bidWinRatePct}% ({analyticsData.sales.bidsAwardedCount}/{analyticsData.sales.bidsSubmittedCount} bids)</p>
                </div>
              </div>

              {/* Invoices List Table */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg font-black text-slate-900">Genuine Catering Invoices</h3>
                    <p className="text-xs text-slate-500">Real invoices recorded in the catering ledger.</p>
                  </div>
                  <button
                    onClick={() => onNavigateTab?.('catering')}
                    className="px-3.5 py-1.5 bg-indigo-50 text-indigo-700 font-bold text-xs rounded-xl hover:bg-indigo-100 cursor-pointer"
                  >
                    + Create Quote / Invoice
                  </button>
                </div>

                {analyticsData.sales.recentInvoices.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No Invoices Found</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Send a proposal or log an off-platform catering booking to generate verified invoices.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase font-mono border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4">Invoice #</th>
                          <th className="py-3 px-4">Client</th>
                          <th className="py-3 px-4">Event Date</th>
                          <th className="py-3 px-4 text-right">Total ($)</th>
                          <th className="py-3 px-4 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analyticsData.sales.recentInvoices.map(inv => (
                          <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-slate-900">
                              {inv.invoiceNumber || inv.id.slice(0, 8)}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-700">
                              {inv.clientName || 'Private Client'}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-500">
                              {inv.eventDate || 'N/A'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                              ${(Number(inv.totalAmount) || 0).toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-bold ${
                                inv.status === 'PAID_IN_FULL' || inv.status === 'paid'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : inv.status === 'DEPOSIT_PAID'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}>
                                {inv.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SHIFTS & SPOTS DRILLDOWN */}
          {activeSubTab === 'shifts' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-white border border-slate-200">
                  <span className="text-xs text-slate-400 font-bold uppercase">Total Bookings</span>
                  <div className="text-2xl font-mono font-black text-slate-900 mt-1">
                    {analyticsData.shifts.totalBookings}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-white border border-slate-200">
                  <span className="text-xs text-slate-400 font-bold uppercase">Confirmed</span>
                  <div className="text-2xl font-mono font-black text-emerald-600 mt-1">
                    {analyticsData.shifts.confirmedShifts}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-white border border-slate-200">
                  <span className="text-xs text-slate-400 font-bold uppercase">Pending Approval</span>
                  <div className="text-2xl font-mono font-black text-amber-600 mt-1">
                    {analyticsData.shifts.pendingApprovalShifts}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-white border border-slate-200">
                  <span className="text-xs text-slate-400 font-bold uppercase">Upcoming</span>
                  <div className="text-2xl font-mono font-black text-sky-600 mt-1">
                    {analyticsData.shifts.upcomingShiftsCount}
                  </div>
                </div>
              </div>

              {/* Calendar-Based Shift Traffic Heatmap Widget */}
              <ShiftCalendarHeatmapWidget
                shifts={analyticsData.shifts.recentShifts.map(s => ({
                  id: s.id,
                  truckId: s.truckId,
                  truckName: truck.name,
                  locationId: s.locationId,
                  locationName: s.locationName,
                  date: s.date,
                  timeSlot: (s as any).timeSlot || (s as any).shiftName || 'Lunch',
                  startTime: s.startTime || '11:00 AM',
                  endTime: s.endTime || '2:30 PM',
                  status: s.status || 'confirmed',
                  fee: (s as any).fee || (s as any).dailyFee || 0
                }))}
              />


              {/* Recent Shifts Table */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg font-black text-slate-900">Verified Shift Bookings</h3>
                    <p className="text-xs text-slate-500">Real schedule entries on the spot booking calendar.</p>
                  </div>
                  <button
                    onClick={() => onNavigateTab?.('calendar')}
                    className="px-3.5 py-1.5 bg-indigo-50 text-indigo-700 font-bold text-xs rounded-xl hover:bg-indigo-100 cursor-pointer"
                  >
                    + Book New Shift
                  </button>
                </div>

                {analyticsData.shifts.recentShifts.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <Calendar className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">0 Shifts on Record</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Select open spots on the calendar to reserve dates for lunch service or weekend events.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase font-mono border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Location</th>
                          <th className="py-3 px-4">Service Time</th>
                          <th className="py-3 px-4">Spot #</th>
                          <th className="py-3 px-4 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analyticsData.shifts.recentShifts.map(s => (
                          <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-slate-900">{s.date}</td>
                            <td className="py-3 px-4 font-semibold text-slate-700">{s.locationName || 'Host Location'}</td>
                            <td className="py-3 px-4 font-mono text-slate-500">
                              {s.startTime && s.endTime ? `${s.startTime} - ${s.endTime}` : (s.targetTimeSlot || 'Standard')}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600">Spot {s.spotNumber ?? '1'}</td>
                            <td className="py-3 px-4 text-center">
                              <span className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-bold ${
                                s.status === 'confirmed'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {s.status || 'pending'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SUBSCRIBERS & AUDIENCE DRILLDOWN */}
          {activeSubTab === 'subscribers' && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-purple-600" />
                      <h3 className="text-lg font-black text-slate-900">Audience Growth Telemetry</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Subscribers who opted in to receive SMS and email notifications for this truck.
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleCopyShareLink}
                      className="px-3.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'Link Copied!' : 'Share Truck Link'}</span>
                    </button>
                  </div>
                </div>

                {analyticsData.subscribers.activeSubscribersCount === 0 ? (
                  <div className="py-12 px-6 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
                    <Users className="w-10 h-10 text-slate-400 mx-auto" />
                    <h4 className="text-base font-bold text-slate-800">0 Active Subscribers</h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Customers subscribe to your truck to receive instant SMS/email notifications when you publish daily spots or drop special dishes.
                    </p>
                    <button
                      onClick={handleCopyShareLink}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedLink ? 'Link Copied to Clipboard!' : 'Copy Public Subscription URL'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={analyticsData.subscribers.growthHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                          <Tooltip content={<CustomAnalyticsTooltip />} />
                          <Line 
                            type="monotone" 
                            dataKey="total" 
                            name="Total Subscribers" 
                            stroke="#8b5cf6" 
                            strokeWidth={3} 
                            dot={{ r: 4, fill: '#8b5cf6' }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-semibold text-purple-900 block">
                          {analyticsData.subscribers.notifyOnLocationUpdateCount} followers opted into automatic daily location push alerts
                        </span>
                        <span className="font-mono text-purple-700 text-[11px]">
                          {analyticsData.subscribers.activeSubscribersCount} total active subscribers
                        </span>
                      </div>
                      <button
                        onClick={() => onNavigateTab?.('followers')}
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Launch Followers CRM & Marketing Portal →</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: REPUTATION & REVIEWS DRILLDOWN */}
          {activeSubTab === 'reviews' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Rating Overview Card */}
                <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
                  <h3 className="text-sm font-bold uppercase text-slate-400 tracking-wider">Reputation Health</h3>
                  <div className="flex items-center gap-3">
                    <span className="text-4xl font-black text-slate-900 font-mono">
                      {analyticsData.reviews.averageRating.toFixed(1)}
                    </span>
                    <div>
                      <div className="flex items-center text-amber-400">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Star
                            key={star}
                            className={`w-4 h-4 ${
                              star <= Math.round(analyticsData.reviews.averageRating)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-slate-500 mt-0.5 block">
                        Based on {analyticsData.reviews.totalReviews} verified reviews
                      </span>
                    </div>
                  </div>

                  {/* Rating Breakdown Bars */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    {analyticsData.reviews.ratingBreakdown.map(rb => (
                      <div key={rb.stars} className="flex items-center gap-2 text-xs">
                        <span className="w-12 text-slate-600 font-mono">{rb.stars} Star</span>
                        <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-amber-400 h-full rounded-full transition-all duration-500"
                            style={{ width: `${rb.percentage}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-mono text-slate-400">{rb.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Reviews List & Sources */}
                <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h3 className="text-lg font-black text-slate-900">Recent Customer Reviews</h3>
                    <span className="text-xs font-mono text-slate-500">
                      {analyticsData.reviews.googleMapsReviewsCount} Google Maps · {analyticsData.reviews.localReviewsCount} Platform
                    </span>
                  </div>

                  {analyticsData.reviews.recentReviews.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <Star className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-xs font-bold text-slate-700">No Reviews Recorded Yet</p>
                      <p className="text-xs text-slate-500">Customer reviews left on your public truck page will appear here.</p>
                      <button
                        onClick={handleCopyShareLink}
                        className="text-xs text-indigo-600 font-bold hover:underline cursor-pointer pt-2 block mx-auto"
                      >
                        Share Truck Page to Gather Reviews →
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto pr-1 space-y-3">
                      {analyticsData.reviews.recentReviews.map(r => (
                        <div key={r.id} className="pt-3 first:pt-0 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 text-xs">{r.userName || 'Verified Foodie'}</span>
                            <div className="flex items-center text-amber-400">
                              {[1, 2, 3, 4, 5].map(s => (
                                <Star
                                  key={s}
                                  className={`w-3 h-3 ${s <= (r.rating || 5) ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`}
                                />
                              ))}
                            </div>
                          </div>
                          <p className="text-xs text-slate-600 italic">"{r.comment}"</p>
                          <div className="flex items-center gap-2 text-[10px] text-slate-400">
                            <span>{r.source === 'google' ? 'Google Reviews' : 'Verified Local Customer'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
