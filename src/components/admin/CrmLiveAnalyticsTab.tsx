import React, { useMemo } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend
} from 'recharts';
import {
  Calendar, TrendingUp, DollarSign, Award, Users, Truck, Target, AlertCircle, RefreshCw, Trash2, CheckCircle2, Sparkles
} from 'lucide-react';
import { CrmContact, UtmTriggerRule } from '../../services/masterCrmService';
import { CrmAnalyticsData, TimeRangeOption } from '../../services/crmAnalyticsService';

interface CrmLiveAnalyticsTabProps {
  contacts: CrmContact[];
  triggers: UtmTriggerRule[];
  analytics: CrmAnalyticsData | null;
  timeRange: TimeRangeOption;
  setTimeRange: (opt: TimeRangeOption) => void;
  customStartDate: string;
  setCustomStartDate: (v: string) => void;
  customEndDate: string;
  setCustomEndDate: (v: string) => void;
  onOpenClearModal: () => void;
  onRestoreSeedData: () => void;
}

const fmtMoney = (n?: number | null) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ROLE_COLORS: Record<string, string> = {
  GUEST_LEAD: '#4f46e5',
  FOODIE: '#f97316',
  FOOD_TRUCK: '#10b981',
  LOCATION_MANAGER: '#0284c7',
  ADMIN: '#8b5cf6'
};

export const CrmLiveAnalyticsTab: React.FC<CrmLiveAnalyticsTabProps> = ({
  contacts,
  triggers,
  analytics,
  timeRange,
  setTimeRange,
  customStartDate,
  setCustomStartDate,
  customEndDate,
  setCustomEndDate,
  onOpenClearModal,
  onRestoreSeedData
}) => {
  const liveStats = useMemo(() => {
    const now = new Date();
    let rangeStart: Date | null = null;
    let rangeEnd: Date | null = null;

    if (timeRange === '24H') {
      rangeStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    } else if (timeRange === '7D') {
      rangeStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (timeRange === '30D') {
      rangeStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (timeRange === '90D') {
      rangeStart = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    } else if (timeRange === 'YTD') {
      rangeStart = new Date(now.getFullYear(), 0, 1);
    } else if (timeRange === 'CUSTOM' && customStartDate) {
      rangeStart = new Date(`${customStartDate}T00:00:00`);
      if (customEndDate) {
        rangeEnd = new Date(`${customEndDate}T23:59:59`);
      }
    }

    const isLeadInRange = (dateStr?: string) => {
      if (timeRange === 'ALL' || !rangeStart) return true;
      if (!dateStr) return true;
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return true;
      if (d < rangeStart) return false;
      if (rangeEnd && d > rangeEnd) return false;
      return true;
    };

    // Deduplicate catering leads across contacts by requestId so metrics never double-count
    const uniqueLeadsMap = new Map<
      string,
      {
        requestId: string;
        eventDate: string;
        status: string;
        budgetAmount: number;
        hasWinner: boolean;
        winningTruckName?: string;
        winningBidAmount: number;
        totalPaidAmount: number;
        competingBidsCount: number;
        allBids: Array<{
          truckId: string;
          truckName: string;
          totalBidAmount: number;
          isWinner: boolean;
        }>;
        utmSource: string;
      }
    >();

    // Track truck performance
    const truckMap = new Map<
      string,
      {
        truckName: string;
        bidsSubmitted: number;
        bidsWon: number;
        wonRevenue: number;
        followers: number;
      }
    >();

    const ensureTruck = (name: string) => {
      const key = (name || 'Unknown Truck').trim();
      if (!truckMap.has(key)) {
        truckMap.set(key, {
          truckName: key,
          bidsSubmitted: 0,
          bidsWon: 0,
          wonRevenue: 0,
          followers: 0
        });
      }
      return truckMap.get(key)!;
    };

    // Audience counts
    let emailReachable = 0;
    let phoneReachable = 0;
    let automationActiveCount = 0;
    let totalFollows = 0;
    let totalReviews = 0;

    const roleCounts: Record<string, number> = {};
    const utmMap = new Map<
      string,
      {
        source: string;
        contacts: number;
        leads: number;
        wonBids: number;
        wonRevenue: number;
      }
    >();

    const ensureUtm = (src?: string) => {
      const key = (src || 'direct').toLowerCase().trim() || 'direct';
      if (!utmMap.has(key)) {
        utmMap.set(key, { source: key, contacts: 0, leads: 0, wonBids: 0, wonRevenue: 0 });
      }
      return utmMap.get(key)!;
    };

    contacts.forEach((c) => {
      if (c.email) emailReachable++;
      if (c.phone && c.phone.trim().length >= 7) phoneReachable++;
      if (c.automationEnabled !== false) automationActiveCount++;
      totalFollows += c.followedTrucksCount || 0;
      totalReviews += c.reviewsCount || 0;

      roleCounts[c.role] = (roleCounts[c.role] || 0) + 1;

      const utmEntry = ensureUtm(c.utmSource);
      utmEntry.contacts += 1;

      (c.followedTrucks || []).forEach((ft) => {
        if (ft.truckName) {
          ensureTruck(ft.truckName).followers += 1;
        }
      });

      (c.cateringLeads || []).forEach((lead) => {
        if (!isLeadInRange(lead.eventDate)) return;
        if (!uniqueLeadsMap.has(lead.requestId)) {
          const hasWinner = Boolean(lead.winningTruckName);
          const wonAmt = hasWinner ? Number(lead.winningBidAmount || lead.budgetAmount || 0) : 0;
          uniqueLeadsMap.set(lead.requestId, {
            requestId: lead.requestId,
            eventDate: lead.eventDate || '',
            status: lead.status,
            budgetAmount: Number(lead.budgetAmount || 0),
            hasWinner,
            winningTruckName: lead.winningTruckName,
            winningBidAmount: wonAmt,
            totalPaidAmount: Number(lead.totalPaidAmount || 0),
            competingBidsCount: lead.allBids?.length || lead.competingBidsCount || 0,
            allBids: (lead.allBids || []).map((b) => ({
              truckId: b.truckId,
              truckName: b.truckName,
              totalBidAmount: Number(b.totalBidAmount || 0),
              isWinner: Boolean(b.isWinningBid || b.status === 'SELECTED' || (lead.winningBidId && b.bidId === lead.winningBidId))
            })),
            utmSource: (c.utmSource || 'direct').toLowerCase().trim() || 'direct'
          });
        }
      });
    });

    const leads = Array.from(uniqueLeadsMap.values());
    let totalLeads = leads.length;
    let leadsWithBids = 0;
    let wonLeads = 0;
    let paidLeads = 0;
    let openLeads = 0;
    let totalWonValue = 0;
    let totalPaidValue = 0;
    let openPipelineBudget = 0;

    // Monthly buckets
    const monthMap = new Map<
      string,
      { month: string; wonValue: number; paidRevenue: number; openBudget: number; leadsCount: number }
    >();

    leads.forEach((l) => {
      const utm = ensureUtm(l.utmSource);
      utm.leads += 1;

      if (l.competingBidsCount > 0 || l.allBids.length > 0) leadsWithBids += 1;

      const monthKey = l.eventDate && l.eventDate.length >= 7 ? l.eventDate.slice(0, 7) : 'Unscheduled';
      if (!monthMap.has(monthKey)) {
        monthMap.set(monthKey, { month: monthKey, wonValue: 0, paidRevenue: 0, openBudget: 0, leadsCount: 0 });
      }
      const mBucket = monthMap.get(monthKey)!;
      mBucket.leadsCount += 1;

      if (l.hasWinner) {
        wonLeads += 1;
        totalWonValue += l.winningBidAmount;
        mBucket.wonValue += l.winningBidAmount;
        utm.wonBids += 1;
        utm.wonRevenue += l.winningBidAmount;
      } else if (l.status !== 'CANCELLED') {
        openLeads += 1;
        openPipelineBudget += l.budgetAmount;
        mBucket.openBudget += l.budgetAmount;
      }

      if (l.totalPaidAmount > 0) {
        paidLeads += 1;
        totalPaidValue += l.totalPaidAmount;
        mBucket.paidRevenue += l.totalPaidAmount;
      }

      // Truck bid metrics
      if (l.allBids.length > 0) {
        l.allBids.forEach((b) => {
          const t = ensureTruck(b.truckName);
          t.bidsSubmitted += 1;
          if (b.isWinner) {
            t.bidsWon += 1;
            t.wonRevenue += b.totalBidAmount;
          }
        });
      } else if (l.hasWinner && l.winningTruckName) {
        const t = ensureTruck(l.winningTruckName);
        t.bidsSubmitted += 1;
        t.bidsWon += 1;
        t.wonRevenue += l.winningBidAmount;
      }
    });

    const winRatePct = totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 100) : 0;
    const avgDealSize = wonLeads > 0 ? totalWonValue / wonLeads : 0;
    const collectionRatePct = totalWonValue > 0 ? Math.round((totalPaidValue / totalWonValue) * 100) : 0;
    const unpaidWonBalance = Math.max(0, totalWonValue - totalPaidValue);

    const monthlyTrend = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));

    const truckLeaderboard = Array.from(truckMap.values())
      .map((t) => ({
        ...t,
        winRate: t.bidsSubmitted > 0 ? Math.round((t.bidsWon / t.bidsSubmitted) * 100) : 0
      }))
      .sort((a, b) => b.wonRevenue - a.wonRevenue || b.followers - a.followers);

    const roleDistribution = Object.entries(roleCounts)
      .map(([role, value]) => ({
        name: role.replace(/_/g, ' '),
        value,
        color: ROLE_COLORS[role] || '#64748b'
      }))
      .sort((a, b) => b.value - a.value);

    const utmAttribution = Array.from(utmMap.values())
      .map((u) => ({
        ...u,
        winRate: u.leads > 0 ? Math.round((u.wonBids / u.leads) * 100) : 0
      }))
      .sort((a, b) => b.wonRevenue - a.wonRevenue || b.contacts - a.contacts);

    // Funnel steps
    const funnelBase = Math.max(contacts.length, totalLeads, 1);
    const funnelSteps = [
      { label: 'Total CRM Contacts', count: contacts.length, pct: 100, color: 'bg-indigo-600' },
      {
        label: 'Catering Leads Submitted',
        count: totalLeads,
        pct: Math.min(100, Math.round((totalLeads / funnelBase) * 100)),
        color: 'bg-sky-500'
      },
      {
        label: 'Leads with Truck Bids',
        count: leadsWithBids,
        pct: totalLeads > 0 ? Math.round((leadsWithBids / totalLeads) * 100) : 0,
        color: 'bg-amber-500'
      },
      {
        label: 'Awarded / Won Contracts',
        count: wonLeads,
        pct: totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 100) : 0,
        color: 'bg-emerald-500'
      },
      {
        label: 'Invoices Paid',
        count: paidLeads,
        pct: wonLeads > 0 ? Math.round((paidLeads / wonLeads) * 100) : 0,
        color: 'bg-emerald-700'
      }
    ];

    // Generate real actionable insights
    const insights: Array<{ tone: 'emerald' | 'amber' | 'indigo'; text: string }> = [];
    if (openLeads > 0) {
      insights.push({
        tone: 'amber',
        text: `${openLeads} open catering RFP${openLeads === 1 ? '' : 's'} (est. $${fmtMoney(openPipelineBudget)} client budget) are still awaiting a winning truck award — follow up via Quick Email or the Open Quote Nudge campaign.`
      });
    }
    if (unpaidWonBalance > 0) {
      insights.push({
        tone: 'indigo',
        text: `$${fmtMoney(unpaidWonBalance)} in awarded catering contracts has not yet been collected as paid invoice revenue (${collectionRatePct}% collected so far).`
      });
    }
    if (truckLeaderboard.length > 0 && truckLeaderboard[0].wonRevenue > 0) {
      const top = truckLeaderboard[0];
      insights.push({
        tone: 'emerald',
        text: `Top performing truck is ${top.truckName} with ${top.bidsWon} won contract${top.bidsWon === 1 ? '' : 's'} ($${fmtMoney(top.wonRevenue)}, ${top.winRate}% bid win rate).`
      });
    }
    if (triggers.filter((t) => t.active).length > 0 && triggers.every((t) => !t.triggerCount)) {
      insights.push({
        tone: 'indigo',
        text: `You have ${triggers.filter((t) => t.active).length} active UTM Automation rule(s) ready to fire — share a tagged URL from the UTM Automations tab to start tracking attribution automatically.`
      });
    }

    return {
      totalLeads,
      wonLeads,
      openLeads,
      paidLeads,
      totalWonValue,
      totalPaidValue,
      openPipelineBudget,
      winRatePct,
      avgDealSize,
      collectionRatePct,
      emailReachable,
      phoneReachable,
      automationActiveCount,
      totalFollows,
      totalReviews,
      monthlyTrend,
      truckLeaderboard,
      roleDistribution,
      utmAttribution,
      funnelSteps,
      insights
    };
  }, [contacts, triggers, timeRange, customStartDate, customEndDate]);

  return (
    <div className="space-y-5">
      {/* Range Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mr-1 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Event Date Range:</span>
          </span>
          {(['ALL', 'YTD', '90D', '30D', '7D', 'CUSTOM'] as TimeRangeOption[]).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setTimeRange(opt)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                timeRange === opt
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {opt === 'ALL' ? 'All Time' : opt}
            </button>
          ))}

          {timeRange === 'CUSTOM' && (
            <div className="flex items-center gap-2 ml-2">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white"
              />
              <span className="text-slate-400 text-xs">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {analytics?.isCleared && (
            <button
              type="button"
              onClick={onRestoreSeedData}
              className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold rounded-xl transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Restore Sample Logs</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenClearModal}
            className="px-3 py-1.5 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-200 dark:border-rose-500/30 text-xs font-bold rounded-xl transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Logs</span>
          </button>
        </div>
      </div>

      {/* Automated Actionable Insights */}
      {liveStats.insights.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Live CRM Intelligence &amp; Recommended Actions</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {liveStats.insights.map((ins, i) => (
              <div
                key={i}
                className={`p-3 rounded-xl border text-xs leading-relaxed flex items-start gap-2 ${
                  ins.tone === 'emerald'
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                    : ins.tone === 'amber'
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
                    : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/80 dark:border-indigo-800/60 text-indigo-900 dark:text-indigo-200'
                }`}
              >
                {ins.tone === 'emerald' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                )}
                <span>{ins.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center justify-between">
            <span>Win Rate</span>
            <Target className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
            {liveStats.winRatePct}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {liveStats.wonLeads} won of {liveStats.totalLeads} leads
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center justify-between">
            <span>Won Value</span>
            <Award className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1.5">
            ${fmtMoney(liveStats.totalWonValue)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
            Avg deal: ${fmtMoney(liveStats.avgDealSize)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center justify-between">
            <span>Paid Revenue</span>
            <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
            ${fmtMoney(liveStats.totalPaidValue)}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
            {liveStats.collectionRatePct}% collected
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center justify-between">
            <span>Open Pipeline</span>
            <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-1.5">
            {liveStats.openLeads} RFPs
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
            Est. ${fmtMoney(liveStats.openPipelineBudget)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center justify-between">
            <span>Reachability</span>
            <Users className="w-3.5 h-3.5 text-sky-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
            {liveStats.emailReachable}/{contacts.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {liveStats.phoneReachable} w/ phone · {liveStats.automationActiveCount} auto
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase flex items-center justify-between">
            <span>Engagement</span>
            <Truck className="w-3.5 h-3.5 text-orange-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
            {liveStats.totalFollows}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Truck follows · {liveStats.totalReviews} reviews
          </div>
        </div>
      </div>

      {/* Row 1: Conversion Funnel + Monthly Revenue & Pipeline Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Catering Conversion Funnel */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">Lead-to-Cash Conversion Funnel</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live progression from CRM contact to paid catering invoice
            </p>
          </div>
          <div className="space-y-3.5">
            {liveStats.funnelSteps.map((step) => (
              <div key={step.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{step.label}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {step.count}{' '}
                    <span className="text-slate-400 font-normal">({step.pct}%)</span>
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${step.color}`}
                    style={{ width: `${Math.max(step.count > 0 ? 6 : 0, step.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly Revenue & Pipeline Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Catering Revenue &amp; Open Pipeline by Event Month</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Actual awarded contracts, paid invoices, and open RFP budgets
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-400">{liveStats.monthlyTrend.length} mo</span>
          </div>
          {liveStats.monthlyTrend.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              No catering leads fall within the selected date range. Try switching to “All Time”.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={liveStats.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" className="dark:opacity-20" />
                  <XAxis dataKey="month" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    formatter={(val: any) => `$${fmtMoney(Number(val))}`}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="wonValue" name="Won Contracts ($)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="paidRevenue" name="Paid Revenue ($)" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="openBudget" name="Open RFP Budget ($)" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Top Food Trucks Leaderboard + Audience Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Food Truck Performance Leaderboard */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Food Truck Performance Leaderboard</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bid win rates, awarded catering revenue, and diner followers per truck
              </p>
            </div>
            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
              {liveStats.truckLeaderboard.length} Active Trucks
            </span>
          </div>

          {liveStats.truckLeaderboard.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No truck bids or follower records found in this date range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase">
                  <tr>
                    <th className="py-2 pr-3 font-bold">Food Truck</th>
                    <th className="py-2 px-3 text-right font-bold">Bids</th>
                    <th className="py-2 px-3 text-right font-bold">Won</th>
                    <th className="py-2 px-3 text-right font-bold">Win Rate</th>
                    <th className="py-2 px-3 text-right font-bold">Won Revenue</th>
                    <th className="py-2 pl-3 text-right font-bold">Followers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {liveStats.truckLeaderboard.map((t, idx) => (
                    <tr key={t.truckName} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold inline-flex items-center justify-center">
                          #{idx + 1}
                        </span>
                        <span>{t.truckName}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {t.bidsSubmitted}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                        {t.bidsWon}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {t.winRate}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        ${fmtMoney(t.wonRevenue)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400 font-semibold">
                        {t.followers}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Audience Role Breakdown */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">Audience Breakdown by Role</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Distribution of your {contacts.length} CRM contacts</p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={liveStats.roleDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {liveStats.roleDistribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    color: '#f8fafc',
                    fontSize: '12px'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {liveStats.roleDistribution.map((item) => (
              <div key={item.name} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  {item.name}: <strong className="text-slate-900 dark:text-white">{item.value}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: UTM & Acquisition Attribution Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">Acquisition Source &amp; UTM Attribution</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              See which traffic sources generate the most catering leads and awarded contract revenue
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {liveStats.utmAttribution.length} Source{liveStats.utmAttribution.length === 1 ? '' : 's'} Tracked
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase">
              <tr>
                <th className="py-2 pr-4 font-bold">Source (utm_source)</th>
                <th className="py-2 px-4 text-right font-bold">Contacts</th>
                <th className="py-2 px-4 text-right font-bold">Catering Leads</th>
                <th className="py-2 px-4 text-right font-bold">Won Bids</th>
                <th className="py-2 px-4 text-right font-bold">Lead Win Rate</th>
                <th className="py-2 pl-4 text-right font-bold">Won Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {liveStats.utmAttribution.map((u) => (
                <tr key={u.source} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-mono font-bold text-indigo-700 dark:text-indigo-300">
                    {u.source}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {u.contacts}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {u.leads}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                    {u.wonBids}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {u.winRate}%
                  </td>
                  <td className="py-2.5 pl-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    ${fmtMoney(u.wonRevenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
