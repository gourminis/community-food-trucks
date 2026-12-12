import React, { useState, useEffect } from 'react';
import { 
  Truck, MapPin, Calendar, UtensilsCrossed, Users, Mail, DollarSign, 
  BarChart3, FileText, Settings, Star, ArrowLeft, ArrowRight, Menu, X, 
  RotateCcw, ShieldCheck, ChevronLeft, ChevronRight, Layers, Sparkles,
  Activity, History, CreditCard, Key, ShieldAlert, Calculator, Server, Globe,
  LayoutGrid, Grid, ChevronDown, Check, ArrowUpRight, Pin, PinOff,
  Maximize2, Minimize2, SlidersHorizontal, Eye, Type, Image, Search, PanelLeftClose, PanelLeftOpen
} from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useNavScaling, GridScaleMode } from '../../context/NavScalingContext';

export interface AdminModuleItem {
  id: string;
  label: string;
  shortDesc: string;
  category: 'OPERATIONS' | 'CRM' | 'FINANCE' | 'SYSTEM' | 'CMS';
  iconName: string;
  isPinned?: boolean;
  order: number;
}

export type ButtonDisplayMode = 'both' | 'icon-only' | 'text-only';
export type AdminLayoutMode = 'left-sidebar' | 'top-header';

export const DEFAULT_ADMIN_MODULES: AdminModuleItem[] = [
  // Operations
  { id: 'trucks', label: 'Food Trucks Fleet', shortDesc: 'Fleet CRUD & Owner Approval', category: 'OPERATIONS', iconName: 'Truck', isPinned: true, order: 0 },
  { id: 'locations', label: 'Authorized Hubs', shortDesc: 'City Hubs & Location Settings', category: 'OPERATIONS', iconName: 'MapPin', isPinned: true, order: 1 },
  { id: 'location-managers', label: 'Location Managers', shortDesc: 'Property Host Directory', category: 'OPERATIONS', iconName: 'Users', isPinned: false, order: 2 },
  { id: 'visitor-log', label: 'Visitors & Maps Logs', shortDesc: 'Telemetry & Maps API Events', category: 'OPERATIONS', iconName: 'Activity', isPinned: false, order: 3 },

  // CRM & Growth
  { id: 'crm-marketing', label: 'Master CRM & Marketing', shortDesc: 'Audience, Templates & UTM Rules', category: 'CRM', iconName: 'Users', isPinned: true, order: 4 },
  { id: 'catering', label: 'Catering Dispatch', shortDesc: 'RFP Proposals & Vendor Bids', category: 'CRM', iconName: 'UtensilsCrossed', isPinned: true, order: 5 },
  { id: 'messaging-gateway', label: 'Email & SMS Gateway', shortDesc: 'Nodemailer & Twilio Config', category: 'CRM', iconName: 'Server', isPinned: false, order: 6 },

  // Finance & Analytics
  { id: 'ledger', label: 'Financial Ledger', shortDesc: 'Vendor Payouts & Stripe Vault', category: 'FINANCE', iconName: 'DollarSign', isPinned: true, order: 7 },
  { id: 'analytics', label: 'SEO & Search Analytics', shortDesc: 'Search Terms & Impressions', category: 'FINANCE', iconName: 'BarChart3', isPinned: false, order: 8 },
  { id: 'integrations', label: 'Square & Tax APIs', shortDesc: 'POS Tokens & Tax Sync', category: 'FINANCE', iconName: 'CreditCard', isPinned: false, order: 9 },

  // System & Audits
  { id: 'users', label: 'User RBAC Matrix', shortDesc: 'Role Permissions & Access', category: 'SYSTEM', iconName: 'Users', isPinned: false, order: 10 },
  { id: 'login-history', label: 'Auth History Audit', shortDesc: 'Session Timestamps & IPs', category: 'SYSTEM', iconName: 'History', isPinned: false, order: 11 },
  { id: 'tax-diagnostic', label: 'WA DOR Tax Tool', shortDesc: 'Department of Revenue Sync', category: 'SYSTEM', iconName: 'Calculator', isPinned: false, order: 12 },
  { id: 'overrides', label: 'Master Overrides', shortDesc: 'Emergency Super-Admin Locks', category: 'SYSTEM', iconName: 'Key', isPinned: false, order: 13 },
  { id: 'bugs', label: 'Telemetry Bug Tracker', shortDesc: 'Error Logs & Exception Audits', category: 'SYSTEM', iconName: 'ShieldAlert', isPinned: false, order: 14 },
  { id: 'system', label: 'System Settings', shortDesc: 'Global Site Configs & Flags', category: 'SYSTEM', iconName: 'Settings', isPinned: false, order: 15 },
  { id: 'foodie-portal', label: 'Foodie Portal Manager', shortDesc: 'Toggle Beta Features & Tabs', category: 'SYSTEM', iconName: 'Settings', isPinned: true, order: 16 },

  // CMS & Copy Studio
  { id: 'cms-studio', label: 'Site Copy CMS Studio', shortDesc: 'Inline Page Text & Banner Copy', category: 'CMS', iconName: 'FileText', isPinned: false, order: 17 },
  { id: 'seo-cms', label: 'Admin SEO CMS', shortDesc: 'Meta Tags, OpenGraph & JSON-LD', category: 'CMS', iconName: 'Globe', isPinned: false, order: 18 }
];

export interface AdminCustomNavHeaderProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  trucksCount?: number;
  locationsCount?: number;
  usersCount?: number;
}

export const ADMIN_CATEGORIES = [
  { key: 'OPERATIONS', label: 'Fleet & Hub Operations', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  { key: 'CRM', label: 'Growth, Marketing & CRM', color: 'text-sky-400 bg-sky-500/10 border-sky-500/20' },
  { key: 'FINANCE', label: 'Finance, Payouts & Tax', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  { key: 'SYSTEM', label: 'System Settings & Security', color: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
  { key: 'CMS', label: 'CMS Copy & SEO Studio', color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' }
];

export const AdminCustomNavHeader: React.FC<AdminCustomNavHeaderProps> = ({
  activeTab,
  onTabChange,
  trucksCount,
  locationsCount,
  usersCount
}) => {
  const { 
    gridScale, 
    setGridScale, 
    cardPadding, 
    cardTextSize, 
    cardIconSize, 
    navBtnPadding, 
    navBtnTextSize, 
    navIconSize, 
    gridColsClass 
  } = useNavScaling();

  const [modules, setModules] = useState<AdminModuleItem[]>(DEFAULT_ADMIN_MODULES);
  const [historyStack, setHistoryStack] = useState<string[]>([activeTab]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [isGridModalOpen, setIsGridModalOpen] = useState(false);
  const [isQuickDrawerOpen, setIsQuickDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Layout & Rail States
  const [layoutMode, setLayoutMode] = useState<AdminLayoutMode>('left-sidebar');
  const [isSidebarRail, setIsSidebarRail] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Docked & Display Mode States for Top Header Mode
  const [isDocked, setIsDocked] = useState(false);
  const [isDockCollapsed, setIsDockCollapsed] = useState(false);
  const [displayMode, setDisplayMode] = useState<ButtonDisplayMode>('both');

  useEffect(() => {
    loadSavedNavPreferences();
  }, []);

  // Sync activeTab into history stack when user navigates
  useEffect(() => {
    if (historyStack[historyIndex] !== activeTab) {
      const newStack = historyStack.slice(0, historyIndex + 1);
      newStack.push(activeTab);
      setHistoryStack(newStack);
      setHistoryIndex(newStack.length - 1);
    }
  }, [activeTab]);

  const loadSavedNavPreferences = async () => {
    try {
      const localLayout = localStorage.getItem('gourminis_admin_layout_mode');
      if (localLayout === 'left-sidebar' || localLayout === 'top-header') {
        setLayoutMode(localLayout);
      }
      const localRail = localStorage.getItem('gourminis_admin_sidebar_rail');
      if (localRail) setIsSidebarRail(localRail === 'true');

      const snap = await getDoc(doc(db, 'navigation_config', 'admin_nav'));
      if (snap.exists()) {
        const data = snap.data();
        if (data.savedModules) setModules(data.savedModules);
        if (typeof data.isDocked === 'boolean') setIsDocked(data.isDocked);
        if (data.displayMode) setDisplayMode(data.displayMode);
        if (data.layoutMode) setLayoutMode(data.layoutMode);
      }
    } catch (e) {
      console.warn('Could not read saved admin_nav config, using defaults:', e);
    }
  };

  const saveNavPreferences = async (updates: {
    savedModules?: AdminModuleItem[];
    isDocked?: boolean;
    gridScale?: GridScaleMode;
    displayMode?: ButtonDisplayMode;
    layoutMode?: AdminLayoutMode;
  }) => {
    try {
      if (updates.layoutMode) {
        localStorage.setItem('gourminis_admin_layout_mode', updates.layoutMode);
      }
      await setDoc(doc(db, 'navigation_config', 'admin_nav'), {
        ...updates,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (e) {
      console.warn('Could not save admin_nav config to Firestore:', e);
    }
  };

  const togglePinModule = (id: string) => {
    const updated = modules.map((m) => m.id === id ? { ...m, isPinned: !m.isPinned } : m);
    setModules(updated);
    saveNavPreferences({ savedModules: updated });
  };

  const handleDisplayModeChange = (mode: ButtonDisplayMode) => {
    setDisplayMode(mode);
    saveNavPreferences({ displayMode: mode });
  };

  const handleScaleChange = (scale: GridScaleMode) => {
    setGridScale(scale);
    saveNavPreferences({ gridScale: scale });
  };

  const handleLayoutToggle = (mode: AdminLayoutMode) => {
    setLayoutMode(mode);
    saveNavPreferences({ layoutMode: mode });
  };

  const toggleSidebarRail = () => {
    const next = !isSidebarRail;
    setIsSidebarRail(next);
    localStorage.setItem('gourminis_admin_sidebar_rail', String(next));
  };

  // Back / Forward History Handlers
  const handleGoBack = () => {
    if (historyIndex > 0) {
      const prevTab = historyStack[historyIndex - 1];
      setHistoryIndex(historyIndex - 1);
      onTabChange(prevTab);
    }
  };

  const handleGoForward = () => {
    if (historyIndex < historyStack.length - 1) {
      const nextTab = historyStack[historyIndex + 1];
      setHistoryIndex(historyIndex + 1);
      onTabChange(nextTab);
    }
  };

  const renderIcon = (iconName: string, className: string = 'w-5 h-5') => {
    switch (iconName) {
      case 'Truck': return <Truck className={className} />;
      case 'MapPin': return <MapPin className={className} />;
      case 'Calendar': return <Calendar className={className} />;
      case 'UtensilsCrossed': return <UtensilsCrossed className={className} />;
      case 'Users': return <Users className={className} />;
      case 'Mail': return <Mail className={className} />;
      case 'DollarSign': return <DollarSign className={className} />;
      case 'BarChart3': return <BarChart3 className={className} />;
      case 'FileText': return <FileText className={className} />;
      case 'Settings': return <Settings className={className} />;
      case 'Activity': return <Activity className={className} />;
      case 'History': return <History className={className} />;
      case 'CreditCard': return <CreditCard className={className} />;
      case 'Key': return <Key className={className} />;
      case 'ShieldAlert': return <ShieldAlert className={className} />;
      case 'Calculator': return <Calculator className={className} />;
      case 'Server': return <Server className={className} />;
      case 'Globe': return <Globe className={className} />;
      default: return <Layers className={className} />;
    }
  };

  const sortedModules = [...modules].sort((a, b) => a.order - b.order);
  const activeModuleItem = sortedModules.find((m) => m.id === activeTab) || sortedModules[0];

  // Filter modules based on search query and category filter
  const filteredModules = sortedModules.filter((m) => {
    const matchesCategory = categoryFilter === 'ALL' || m.category === categoryFilter;
    if (!searchQuery.trim()) return matchesCategory;
    const q = searchQuery.toLowerCase();
    return matchesCategory && (
      m.label.toLowerCase().includes(q) ||
      m.shortDesc.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q)
    );
  });

  const getModuleBadge = (id: string) => {
    if (id === 'trucks' && typeof trucksCount === 'number') return `${trucksCount} Trucks`;
    if (id === 'locations' && typeof locationsCount === 'number') return `${locationsCount} Hubs`;
    if (id === 'users' && typeof usersCount === 'number') return `${usersCount} Users`;
    return null;
  };

  // Scale tokens
  const scaleGridCols = `${gridColsClass} gap-3`;
  const scaleCardPadding = cardPadding;
  const scaleTextSize = cardTextSize;
  const scaleIconSize = cardIconSize;

  const showLabel = displayMode !== 'icon-only';
  const showIcon = displayMode !== 'text-only';

  return (
    <>
      {/* ================= 1. LEFT NAVIGATION SIDEBAR ================= */}
      {layoutMode === 'left-sidebar' && (
        <aside
          className={`bg-slate-900 border-r border-slate-800 text-slate-100 transition-all duration-300 flex flex-col justify-between shrink-0 rounded-2xl shadow-xl z-30 ${
            isSidebarRail ? 'w-20' : 'w-72'
          }`}
        >
          {/* Sidebar Top Header & Command Search */}
          <div className="p-3.5 space-y-3">
            {/* Logo / Title & Rail Toggle Button */}
            <div className="flex items-center justify-between px-1">
              {!isSidebarRail && (
                <div className="flex items-center space-x-2 truncate">
                  <div className="p-1.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider truncate">Master Admin Hub</h3>
                    <p className="text-[10px] text-slate-400">18 Admin Tools</p>
                  </div>
                </div>
              )}

              <button
                onClick={toggleSidebarRail}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition cursor-pointer ml-auto"
                title={isSidebarRail ? 'Expand Left Sidebar' : 'Collapse to Iconic Rail'}
              >
                {isSidebarRail ? <PanelLeftOpen className="w-4 h-4 text-amber-400" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>
            </div>

            {/* Instant Admin Search Input */}
            {!isSidebarRail ? (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search admin tools..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500 font-medium"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-2 text-slate-500 hover:text-white text-[10px] bg-slate-800 rounded px-1"
                  >
                    Clear
                  </button>
                )}
              </div>
            ) : (
              <button
                onClick={() => setIsSidebarRail(false)}
                className="w-full py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl flex justify-center text-slate-400 cursor-pointer"
                title="Search Tools"
              >
                <Search className="w-4 h-4 text-amber-400" />
              </button>
            )}

            {/* Category Filter Pills (When Expanded) */}
            {!isSidebarRail && (
              <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[10px] font-bold">
                <button
                  onClick={() => setCategoryFilter('ALL')}
                  className={`px-2 py-0.5 rounded-lg transition cursor-pointer shrink-0 ${
                    categoryFilter === 'ALL' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  All (18)
                </button>
                {ADMIN_CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    onClick={() => setCategoryFilter(c.key)}
                    className={`px-2 py-0.5 rounded-lg transition cursor-pointer shrink-0 ${
                      categoryFilter === c.key ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {c.key}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sidebar Navigation Items List */}
          <div className="flex-1 overflow-y-auto px-2.5 space-y-4 max-h-[calc(100vh-220px)] pr-1">
            {ADMIN_CATEGORIES.map((cat) => {
              const catModules = filteredModules.filter((m) => m.category === cat.key);
              if (catModules.length === 0) return null;

              return (
                <div key={cat.key} className="space-y-1">
                  {!isSidebarRail && (
                    <div className="px-2 py-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider border-b border-slate-800/60 mb-1">
                      <span className={cat.color.split(' ')[0]}>{cat.label}</span>
                      <span className="text-slate-600 font-mono">{catModules.length}</span>
                    </div>
                  )}

                  <div className="space-y-1">
                    {catModules.map((m) => {
                      const isActive = m.id === activeTab;
                      const badge = getModuleBadge(m.id);

                      return (
                        <button
                          key={m.id}
                          onClick={() => onTabChange(m.id)}
                          className={`w-full flex items-center transition cursor-pointer rounded-xl ${
                            isSidebarRail ? 'justify-center p-2.5' : 'justify-between p-2.5'
                          } ${
                            isActive
                              ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                              : 'hover:bg-slate-800/80 text-slate-300 border border-transparent hover:border-slate-800'
                          }`}
                          title={`${m.label} — ${m.shortDesc}`}
                        >
                          <div className={`flex items-center ${isSidebarRail ? 'justify-center' : 'space-x-2.5 truncate'}`}>
                            <div className={`p-1.5 rounded-lg shrink-0 ${
                              isActive ? 'bg-slate-950 text-amber-400' : 'bg-slate-950/80 text-amber-400 border border-slate-800'
                            }`}>
                              {renderIcon(m.iconName, 'w-4 h-4')}
                            </div>

                            {!isSidebarRail && (
                              <div className="truncate text-left">
                                <span className="text-xs block truncate leading-tight">{m.label}</span>
                                <span className={`text-[10px] block truncate font-normal ${isActive ? 'text-slate-900' : 'text-slate-400'}`}>
                                  {m.shortDesc}
                                </span>
                              </div>
                            )}
                          </div>

                          {!isSidebarRail && badge && (
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shrink-0 ${
                              isActive ? 'bg-slate-950 text-amber-300' : 'bg-slate-800 text-slate-400'
                            }`}>
                              {badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sidebar Footer Controls */}
          <div className="p-3 border-t border-slate-800/80 bg-slate-950/60 rounded-b-2xl space-y-2">
            {!isSidebarRail ? (
              <div className="flex items-center justify-between text-xs">
                <button
                  onClick={() => setIsGridModalOpen(true)}
                  className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-[11px] transition flex items-center space-x-1 cursor-pointer shadow-xs"
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Launch Grid Hub</span>
                </button>

                <button
                  onClick={() => handleLayoutToggle('top-header')}
                  className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer text-[10px]"
                  title="Switch to Top Header Navigation"
                >
                  Top Header Mode
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsGridModalOpen(true)}
                className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl flex justify-center cursor-pointer shadow-xs"
                title="Launch Touch Grid Hub"
              >
                <Grid className="w-4 h-4" />
              </button>
            )}
          </div>
        </aside>
      )}

      {/* ================= 2. TOP HEADER NAVIGATION BAR ================= */}
      {layoutMode === 'top-header' && (
        <div className="bg-slate-900 border-b border-slate-800 text-slate-100 sticky top-0 z-40 shadow-2xl space-y-0 rounded-2xl mb-6">
          <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <button
                onClick={handleGoBack}
                disabled={historyIndex <= 0}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 rounded-xl transition cursor-pointer"
                title="Back"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleGoForward}
                disabled={historyIndex >= historyStack.length - 1}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 rounded-xl transition cursor-pointer"
                title="Forward"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div className="h-5 w-px bg-slate-800 mx-1" />

              <button
                onClick={() => setIsGridModalOpen(true)}
                className="px-3 py-1.5 bg-amber-500 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer flex items-center space-x-1.5 shadow-xs"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>All 18 Modules</span>
              </button>
            </div>

            {/* Active Module Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsQuickDrawerOpen(!isQuickDrawerOpen)}
                className="flex items-center space-x-2 bg-slate-950 border border-slate-800 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
              >
                <span className="text-amber-400 font-extrabold">{activeModuleItem.label}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isQuickDrawerOpen && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-72 bg-slate-950 border border-slate-800 rounded-2xl p-3 shadow-2xl z-50 max-h-80 overflow-y-auto text-xs space-y-1">
                  {sortedModules.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        onTabChange(m.id);
                        setIsQuickDrawerOpen(false);
                      }}
                      className={`w-full p-2 rounded-xl text-left flex items-center justify-between transition cursor-pointer ${
                        m.id === activeTab ? 'bg-amber-500 text-slate-950 font-bold' : 'hover:bg-slate-900 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center space-x-2 truncate">
                        {renderIcon(m.iconName, 'w-4 h-4')}
                        <span className="truncate">{m.label}</span>
                      </div>
                      {m.id === activeTab && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => handleLayoutToggle('left-sidebar')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center space-x-1"
                title="Switch to Left Sidebar Navigation"
              >
                <PanelLeftOpen className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Left Sidebar Mode</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 3. ALL MODULES TOUCH GRID LAUNCHER MODAL ================= */}
      {isGridModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-5xl w-full p-4 sm:p-8 space-y-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-4 gap-4">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30">
                  <LayoutGrid className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Master Admin Touch Grid Hub</h2>
                  <p className="text-xs sm:text-sm text-slate-400">Instant access to all 18 Master Site Administration tools.</p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setIsGridModalOpen(false)}
                  className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Categorized Modules Grid */}
            <div className="space-y-6">
              {ADMIN_CATEGORIES.map((cat) => {
                const categoryModules = sortedModules.filter((m) => m.category === cat.key);
                if (categoryModules.length === 0) return null;

                return (
                  <div key={cat.key} className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <span className={`text-xs font-extrabold uppercase tracking-wider ${cat.color.split(' ')[0]}`}>{cat.label}</span>
                      <div className="h-px flex-1 bg-slate-800" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {categoryModules.map((m) => {
                        const isActive = m.id === activeTab;
                        const badge = getModuleBadge(m.id);

                        return (
                          <div
                            key={m.id}
                            className={`group relative bg-slate-950 border rounded-2xl p-4 flex flex-col justify-between transition cursor-pointer ${
                              isActive
                                ? 'border-amber-500 ring-2 ring-amber-500/30 shadow-lg shadow-amber-500/10'
                                : 'border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
                            }`}
                            onClick={() => {
                              onTabChange(m.id);
                              setIsGridModalOpen(false);
                            }}
                          >
                            <div className="flex items-start justify-between">
                              <div className="p-2 bg-slate-900 group-hover:bg-amber-500 group-hover:text-slate-950 text-amber-400 rounded-xl transition border border-slate-800">
                                {renderIcon(m.iconName, 'w-5 h-5')}
                              </div>

                              {badge && (
                                <span className="px-2 py-0.5 bg-slate-900 text-amber-300 rounded text-[10px] font-mono font-bold border border-slate-800">
                                  {badge}
                                </span>
                              )}
                            </div>

                            <div className="mt-3">
                              <div className="flex items-center justify-between">
                                <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition">{m.label}</h4>
                                <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 transition" />
                              </div>
                              <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">{m.shortDesc}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
