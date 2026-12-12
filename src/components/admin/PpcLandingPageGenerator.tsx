import React, { useState } from 'react';
import { 
  Rocket, 
  Copy, 
  Check, 
  ExternalLink, 
  Sparkles, 
  Building2, 
  UtensilsCrossed, 
  HeartHandshake, 
  Users,
  Layers,
  Search
} from 'lucide-react';

interface CampaignTemplate {
  id: string;
  campaignName: string;
  targetCity: string;
  eventType: string;
  recommendedHeadline: string;
  targetPath: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  estimatedCpc: string;
  averageLeadValue: string;
}

const PPC_CAMPAIGNS: CampaignTemplate[] = [
  {
    id: 'campaign_bellevue_corporate',
    campaignName: 'Bellevue Corporate Campus Lunch Catering',
    targetCity: 'Bellevue',
    eventType: 'Corporate Lunch & Learn',
    recommendedHeadline: 'Premier Corporate Food Truck Catering in Bellevue, WA',
    targetPath: '/catering/bellevue',
    utmSource: 'google_adwords',
    utmMedium: 'cpc',
    utmCampaign: 'bellevue_corporate_catering_ppc',
    estimatedCpc: '$4.20 - $7.50',
    averageLeadValue: '$1,800 - $4,500'
  },
  {
    id: 'campaign_seattle_tech',
    campaignName: 'Seattle Tech Campus Summits & Happy Hours',
    targetCity: 'Seattle',
    eventType: 'Tech Campus Tech Summit',
    recommendedHeadline: 'Book Certified Seattle Food Trucks for Office Events',
    targetPath: '/catering/seattle',
    utmSource: 'google_adwords',
    utmMedium: 'cpc',
    utmCampaign: 'seattle_tech_campus_ppc',
    estimatedCpc: '$5.10 - $8.90',
    averageLeadValue: '$2,500 - $6,000'
  },
  {
    id: 'campaign_redmond_wedding',
    campaignName: 'Eastside Weddings & Private Receptions',
    targetCity: 'Redmond',
    eventType: 'Wedding & Reception',
    recommendedHeadline: 'Unique Food Truck Catering for Weddings & Receptions',
    targetPath: '/catering/redmond',
    utmSource: 'google_adwords',
    utmMedium: 'cpc',
    utmCampaign: 'eastside_weddings_ppc',
    estimatedCpc: '$3.80 - $6.20',
    averageLeadValue: '$3,000 - $8,500'
  },
  {
    id: 'campaign_kirkland_community',
    campaignName: 'Kirkland Festivals & Public Block Parties',
    targetCity: 'Kirkland',
    eventType: 'Community Festival / Block Party',
    recommendedHeadline: 'Schedule Certified Food Trucks for Kirkland Community Events',
    targetPath: '/catering/kirkland',
    utmSource: 'google_adwords',
    utmMedium: 'cpc',
    utmCampaign: 'kirkland_festivals_ppc',
    estimatedCpc: '$2.90 - $4.80',
    averageLeadValue: '$1,200 - $3,200'
  }
];

export function PpcLandingPageGenerator() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const getFullAdwordsUrl = (c: CampaignTemplate) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bellevuefoodtrucks.com';
    return `${origin}${c.targetPath}?utm_source=${c.utmSource}&utm_medium=${c.utmMedium}&utm_campaign=${c.utmCampaign}&event_type=${encodeURIComponent(c.eventType)}`;
  };

  const copyToClipboard = (c: CampaignTemplate) => {
    const url = getFullAdwordsUrl(c);
    navigator.clipboard.writeText(url);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <Rocket className="w-4 h-4" />
            </span>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              High-Intent PPC Campaign Landing Page Generator
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Copy pre-configured target URLs for Google AdWords ad groups targeting high-intent food truck catering searches.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {PPC_CAMPAIGNS.map((c) => (
          <div 
            key={c.id} 
            className="p-5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3 relative group"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                  {c.targetCity} Campaign
                </span>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                  {c.campaignName}
                </h4>
              </div>

              <div className="text-right text-[11px] font-mono shrink-0">
                <span className="text-emerald-600 dark:text-emerald-400 font-black block">
                  Est. Lead: {c.averageLeadValue}
                </span>
                <span className="text-slate-400 text-[10px]">
                  CPC: {c.estimatedCpc}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
              "{c.recommendedHeadline}"
            </p>

            <div className="p-2.5 bg-slate-900 rounded-xl text-[11px] font-mono text-purple-300 break-all select-all flex items-center justify-between gap-2">
              <span className="truncate">{getFullAdwordsUrl(c)}</span>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700/80">
              <a
                href={getFullAdwordsUrl(c)}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Test Landing Page</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <button
                type="button"
                onClick={() => copyToClipboard(c)}
                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {copiedId === c.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span>AdWords URL Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy PPC URL</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
