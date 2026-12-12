import React, { useState, useEffect } from 'react';
import { 
  BarChart2, 
  Target, 
  MousePointerClick, 
  TrendingUp, 
  Users, 
  ExternalLink,
  ShieldCheck,
  Zap,
  ArrowUpRight
} from 'lucide-react';
import { utmAnalyticsService, UtmVisitorSession } from '../../hooks/useUtmTracker';

export function UtmAttributionAnalytics() {
  const [sessions, setSessions] = useState<UtmVisitorSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = utmAnalyticsService.subscribeSessions((data) => {
      setSessions(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const totalSessions = sessions.length;
  const convertedSessions = sessions.filter(s => s.hasConverted);
  const conversionRate = totalSessions > 0 ? ((convertedSessions.length / totalSessions) * 100).toFixed(1) : '0.0';
  const gclidSessions = sessions.filter(s => s.gclid);
  const paidPpcShare = totalSessions > 0 ? ((gclidSessions.length / totalSessions) * 100).toFixed(1) : '0.0';

  // Group by utm_source
  const sourceCounts: Record<string, number> = {};
  sessions.forEach(s => {
    const src = s.utm_source || 'organic / direct';
    sourceCounts[src] = (sourceCounts[src] || 0) + 1;
  });

  // Group by utm_campaign
  const campaignCounts: Record<string, { total: number; converted: number }> = {};
  sessions.forEach(s => {
    const camp = s.utm_campaign || 'direct_visit';
    if (!campaignCounts[camp]) {
      campaignCounts[camp] = { total: 0, converted: 0 };
    }
    campaignCounts[camp].total += 1;
    if (s.hasConverted) {
      campaignCounts[camp].converted += 1;
    }
  });

  if (loading) {
    return <div className="p-6 text-center text-slate-400">Loading UTM Lead Attribution Analytics...</div>;
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <BarChart2 className="w-4 h-4" />
            </span>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              UTM Lead Attribution & AdWords Campaign Analytics
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time breakdown of incoming Google AdWords PPC clicks, UTM campaigns, and Catering RFP conversion rates.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-500/20">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Realtime Firestore Feed</span>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700">
          <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
            Total Tracked Visitors
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {totalSessions}
          </div>
          <span className="text-[10px] text-slate-500 mt-1 block">UTM / Click ID Captured</span>
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700">
          <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
            Converted Catering RFPs
          </span>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {convertedSessions.length}
          </div>
          <span className="text-[10px] text-slate-500 mt-1 block">Lead Form Completed</span>
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700">
          <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
            Conversion Rate
          </span>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1">
            {conversionRate}%
          </div>
          <span className="text-[10px] text-slate-500 mt-1 block">Visitor to Catering Lead</span>
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700">
          <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
            Google Ads Paid Share (`gclid`)
          </span>
          <div className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
            {paidPpcShare}%
          </div>
          <span className="text-[10px] text-slate-500 mt-1 block">{gclidSessions.length} Paid AdWords Clicks</span>
        </div>
      </div>

      {/* Traffic Sources & Campaign Performance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Source Distribution */}
        <div className="p-5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
          <h4 className="text-xs font-black uppercase text-slate-900 dark:text-white tracking-wider">
            Lead Source Distribution (`utm_source`)
          </h4>
          <div className="space-y-2">
            {Object.entries(sourceCounts).map(([src, count]) => {
              const pct = totalSessions > 0 ? ((count / totalSessions) * 100).toFixed(0) : '0';
              return (
                <div key={src} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span className="font-mono">{src}</span>
                    <span>{count} visits ({pct}%)</span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full" 
                      style={{ width: `${pct}%` }} 
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Campaign Performance Table */}
        <div className="p-5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
          <h4 className="text-xs font-black uppercase text-slate-900 dark:text-white tracking-wider">
            Campaign Performance (`utm_campaign`)
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-400 uppercase text-[10px]">
                  <th className="pb-2">Campaign</th>
                  <th className="pb-2">Visits</th>
                  <th className="pb-2">Leads</th>
                  <th className="pb-2">Conv. %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60">
                {Object.entries(campaignCounts).map(([camp, data]) => {
                  const rate = data.total > 0 ? ((data.converted / data.total) * 100).toFixed(0) : '0';
                  return (
                    <tr key={camp} className="text-slate-800 dark:text-slate-200">
                      <td className="py-2 font-bold truncate max-w-[120px]">{camp}</td>
                      <td className="py-2">{data.total}</td>
                      <td className="py-2 text-emerald-600 dark:text-emerald-400 font-bold">{data.converted}</td>
                      <td className="py-2">{rate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
