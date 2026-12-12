import React, { useState, useMemo } from 'react';
import {
  LayoutDashboard,
  Truck,
  MapPin,
  DollarSign,
  Grid,
  Search,
  X,
  ShieldCheck,
  Users,
  Activity,
  Globe,
  ShieldAlert,
  QrCode,
  Calculator,
  CreditCard,
  UtensilsCrossed,
  Server,
  History,
  Key,
  Settings,
  FileText,
  ChevronRight,
  Sparkles,
  Mail
} from 'lucide-react';

export interface AdminModuleItem {
  id: string;
  label: string;
  shortDesc: string;
  category: 'OPERATIONS' | 'CRM' | 'FINANCE' | 'SYSTEM' | 'CMS';
  icon: React.ReactNode;
  badge?: string | number;
}

export interface AdminMobileBottomNavProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  trucksCount?: number;
  locationsCount?: number;
  usersCount?: number;
  rfpCount?: number;
}

export const AdminMobileBottomNav: React.FC<AdminMobileBottomNavProps> = ({
  activeTab,
  onTabChange,
  trucksCount = 14,
  locationsCount = 5,
  usersCount = 28,
  rfpCount = 3
}) => {
  const [isGridOpen, setIsGridOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('ALL');

  const allModules: AdminModuleItem[] = useMemo(
    () => [
      // Dashboard & Telemetry
      { id: 'dashboard', label: 'Operations Overview', shortDesc: 'Triage, RFPs & Live Pulse', category: 'OPERATIONS', icon: <LayoutDashboard className="w-5 h-5 text-indigo-500 dark:text-indigo-400" /> },
      { id: 'all-apps', label: 'All Apps', shortDesc: '21-Module App Launchpad', category: 'OPERATIONS', icon: <Grid className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />, badge: 21 },
      { id: 'foodie-portal', label: 'Foodie Portal Manager', shortDesc: 'Toggle Beta Features & Tabs', category: 'SYSTEM', icon: <Sparkles className="w-5 h-5 text-rose-400" />, badge: 'Beta' },
      { id: 'activity-stream', label: 'Activity Stream', shortDesc: 'Chronological Audit Logs', category: 'OPERATIONS', icon: <Activity className="w-5 h-5 text-amber-400" /> },
      { id: 'analytics', label: 'SEO & Search Terms', shortDesc: 'Keywords & Impressions', category: 'OPERATIONS', icon: <Globe className="w-5 h-5 text-sky-400" /> },
      { id: 'visitor-log', label: 'Visitor Telemetry', shortDesc: 'Live Visitor & Maps Events', category: 'OPERATIONS', icon: <Globe className="w-5 h-5 text-emerald-400" /> },
      { id: 'bugs', label: 'Bug Telemetry', shortDesc: 'Exception Error Audits', category: 'OPERATIONS', icon: <ShieldAlert className="w-5 h-5 text-rose-400" /> },

      // Fleet & Locations
      { id: 'trucks', label: 'Food Trucks Directory', shortDesc: 'Fleet CRUD & Approvals', category: 'OPERATIONS', icon: <Truck className="w-5 h-5 text-amber-400" />, badge: trucksCount },
      { id: 'qr-studio', label: 'Window QR Sign Studio', shortDesc: 'Window Posters & Links', category: 'OPERATIONS', icon: <QrCode className="w-5 h-5 text-amber-400" /> },
      { id: 'location-managers', label: 'Host Managers', shortDesc: 'Property Host Directory', category: 'OPERATIONS', icon: <Users className="w-5 h-5 text-indigo-400" /> },
      { id: 'locations', label: 'Authorized Hubs', shortDesc: 'City Hubs & Zone Maps', category: 'OPERATIONS', icon: <MapPin className="w-5 h-5 text-emerald-400" />, badge: locationsCount },
      { id: 'tax-diagnostic', label: 'WA DOR Tax Sync', shortDesc: 'Department of Revenue Sync', category: 'FINANCE', icon: <Calculator className="w-5 h-5 text-teal-400" /> },

      // Finance & Growth
      { id: 'ledger', label: 'Financial Ledger', shortDesc: 'Payouts & Stripe Vault', category: 'FINANCE', icon: <DollarSign className="w-5 h-5 text-emerald-400" /> },
      { id: 'integrations', label: 'Square & Tax APIs', shortDesc: 'POS Tokens & Tax Sync', category: 'FINANCE', icon: <CreditCard className="w-5 h-5 text-teal-400" /> },
      { id: 'crm-marketing', label: 'Master CRM', shortDesc: 'Audience & Campaign Rules', category: 'CRM', icon: <Users className="w-5 h-5 text-purple-400" /> },
      { id: 'catering', label: 'Catering Dispatch', shortDesc: 'RFP Proposals & Vendor Bids', category: 'CRM', icon: <UtensilsCrossed className="w-5 h-5 text-sky-400" />, badge: rfpCount },
      { id: 'email-studio', label: 'Email Template Studio', shortDesc: 'Drag & Drop Visual Builder', category: 'CRM', icon: <Mail className="w-5 h-5 text-indigo-400" />, badge: 13 },
      { id: 'messaging-gateway', label: 'Email & SMS Gateway', shortDesc: 'Nodemailer & Twilio Proxy', category: 'CRM', icon: <Server className="w-5 h-5 text-sky-400" /> },

      // System & CMS
      { id: 'users', label: 'User RBAC Matrix', shortDesc: 'Permissions & Accounts', category: 'SYSTEM', icon: <Users className="w-5 h-5 text-purple-400" />, badge: usersCount },
      { id: 'login-history', label: 'Auth History Audit', shortDesc: 'Timestamps & IPs', category: 'SYSTEM', icon: <History className="w-5 h-5 text-slate-400" /> },
      { id: 'overrides', label: 'Master Overrides', shortDesc: 'Emergency Locks', category: 'SYSTEM', icon: <Key className="w-5 h-5 text-rose-400" /> },
      { id: 'system', label: 'System Settings', shortDesc: 'Global Config Flags', category: 'SYSTEM', icon: <Settings className="w-5 h-5 text-slate-300" /> },
      { id: 'cms-studio', label: 'Site Copy CMS', shortDesc: 'Inline Page Text', category: 'CMS', icon: <FileText className="w-5 h-5 text-rose-400" /> },
      { id: 'seo-cms', label: 'SEO CMS Studio', shortDesc: 'Meta Tags & OpenGraph', category: 'CMS', icon: <Globe className="w-5 h-5 text-rose-400" /> },
      { id: 'classifieds', label: 'Classifieds Moderation', shortDesc: 'Equipment & Listings Queue', category: 'OPERATIONS', icon: <Truck className="w-5 h-5 text-amber-400" /> },
      { id: 'trading-cards', label: 'Trading Cards', shortDesc: 'Collectibles & Rewards', category: 'CRM', icon: <Sparkles className="w-5 h-5 text-amber-400" /> },
      { id: 'ghost-studio', label: 'Ghost Network Studio', shortDesc: 'Unclaimed Profiles & Outreach', category: 'OPERATIONS', icon: <Globe className="w-5 h-5 text-sky-400" /> }
    ],
    [trucksCount, locationsCount, usersCount, rfpCount]
  );

  const filteredModules = useMemo(() => {
    return allModules.filter((m) => {
      if (activeCategory !== 'ALL' && m.category !== activeCategory) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return m.label.toLowerCase().includes(q) || m.shortDesc.toLowerCase().includes(q);
    });
  }, [allModules, activeCategory, searchQuery]);

  const handleSelectModule = (id: string) => {
    onTabChange(id);
    setIsGridOpen(false);
  };

  const primaryBottomTabs = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'trucks', label: 'Trucks', icon: Truck, badge: trucksCount },
    { id: 'locations', label: 'Hubs', icon: MapPin, badge: locationsCount },
    { id: 'ledger', label: 'Ledger', icon: DollarSign },
  ];

  return (
    <>
      {/* FIXED BOTTOM TAB BAR (VISIBLE ON MOBILE < 1024px) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-[80] bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800/90 shadow-lg px-2 py-1.5 pb-safe">
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto items-center">
          {primaryBottomTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id && !isGridOpen;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setIsGridOpen(false);
                  onTabChange(tab.id);
                }}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl transition-all cursor-pointer relative ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400 font-extrabold bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-amber-400 scale-110' : 'text-slate-400'}`} />
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 px-1 py-0.2 bg-amber-500 text-slate-950 text-[9px] font-black rounded-full min-w-[14px] text-center">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] mt-0.5 truncate">{tab.label}</span>
              </button>
            );
          })}

          {/* MORE APPS GRID BUTTON */}
          <button
            type="button"
            onClick={() => setIsGridOpen(!isGridOpen)}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl transition-all cursor-pointer relative ${
              isGridOpen
                ? 'text-indigo-300 font-extrabold bg-indigo-500/20 border border-indigo-500/30'
                : 'text-indigo-400 hover:text-indigo-300 font-medium'
            }`}
          >
            <Grid className={`w-5 h-5 ${isGridOpen ? 'text-indigo-300 scale-110' : 'text-indigo-400'}`} />
            <span className="text-[10px] mt-0.5 truncate font-bold">More Apps</span>
          </button>
        </div>
      </div>

      {/* SLIDE-UP MOBILE APP GRID LAUNCHER SHEET */}
      {isGridOpen && (
        <div className="lg:hidden fixed inset-0 z-[90] flex flex-col justify-end animate-in fade-in">
          {/* Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md cursor-pointer"
            onClick={() => setIsGridOpen(false)}
          />

          {/* Slide-Up Bottom Sheet */}
          <div className="relative z-10 w-full bg-slate-900 border-t border-slate-800 rounded-t-3xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden">
            {/* Grab Handle */}
            <div className="w-12 h-1.5 bg-slate-700 rounded-full mx-auto my-2.5 shrink-0" />

            {/* Sheet Header */}
            <div className="px-4 pb-3 border-b border-slate-800/80 space-y-3 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white uppercase tracking-wider">Master Admin App Grid</h3>
                    <p className="text-[10px] text-slate-400">18+ Platform Controls & System Tools</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsGridOpen(false)}
                  className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5 text-rose-400" />
                </button>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 18+ admin tools..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-medium"
                />
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
                {['ALL', 'OPERATIONS', 'CRM', 'FINANCE', 'SYSTEM', 'CMS'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                      activeCategory === cat
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-800/80 text-slate-400 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable App Cards Grid */}
            <div className="p-4 overflow-y-auto space-y-2 flex-1" style={{ WebkitOverflowScrolling: 'touch' }}>
              <div className="grid grid-cols-2 gap-2.5">
                {filteredModules.map((item) => {
                  const isActive = activeTab === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectModule(item.id)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isActive
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg scale-[1.01]'
                          : 'bg-slate-950/80 border-slate-800/90 text-slate-200 hover:bg-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-xl shrink-0 ${isActive ? 'bg-slate-950 text-amber-400' : 'bg-slate-900 border border-slate-800'}`}>
                          {item.icon}
                        </div>
                        {item.badge !== undefined && (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black ${
                            isActive ? 'bg-slate-950 text-amber-300' : 'bg-slate-800 text-slate-300'
                          }`}>
                            {item.badge}
                          </span>
                        )}
                      </div>

                      <div>
                        <h4 className="font-extrabold text-xs truncate leading-tight">{item.label}</h4>
                        <p className={`text-[10px] truncate mt-0.5 font-medium ${isActive ? 'text-slate-900' : 'text-slate-400'}`}>
                          {item.shortDesc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {filteredModules.length === 0 && (
                <div className="py-12 text-center text-slate-500 space-y-2">
                  <Search className="w-8 h-8 mx-auto text-slate-600" />
                  <p className="text-xs font-bold">No admin tools match "{searchQuery}"</p>
                  <p className="text-[10px]">Try clearing search or selecting another category.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
