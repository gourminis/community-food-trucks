import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, Truck, MapPin, DollarSign, MessageSquare, 
  ChevronDown, ChevronRight, ChevronUp, Search, ShieldCheck, Users, 
  Activity, UtensilsCrossed, Server, CreditCard, 
  Calculator, History, Key, ShieldAlert, Settings, FileText, 
  Globe, PanelLeftClose, PanelLeftOpen, Sparkles, Check, Grid, QrCode, X, Smartphone, Layers, Tag,
  ArrowUpDown, GripVertical, Save, RotateCcw, AlertTriangle, Pencil, Mail
} from 'lucide-react';
import { useAuth } from '../../firebase';
import {
  sidebarNavOrderService,
  SidebarNavOrderConfig,
  applySidebarNavOrder,
  extractSidebarNavOrder,
  setSectionLabelInConfig,
  setItemOverrideInConfig
} from '../../services/sidebarNavOrderService';

export interface NavSubItem {
  id: string;
  label: string;
  shortDesc: string;
  icon: React.ReactNode;
  badge?: string | number;
}

export interface NavGroup {
  id: string;
  sectionKey: string;
  title: string;
  icon: React.ReactNode;
  colorClass: string;
  items: NavSubItem[];
}

export interface SidebarNavigationProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  trucksCount?: number;
  locationsCount?: number;
  usersCount?: number;
  rfpCount?: number;
}

type AdminDragState =
  | { kind: 'group'; sectionKey: string }
  | { kind: 'item'; sectionKey: string; itemId: string }
  | null;

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  activeTab,
  onTabChange,
  trucksCount = 14,
  locationsCount = 5,
  usersCount = 28,
  rfpCount = 3
}) => {
  const { isSuperAdmin, isRealSuperAdmin } = useAuth();
  const canEditSiteWideOrder = Boolean(isSuperAdmin || isRealSuperAdmin);

  const [isRailCollapsed, setIsRailCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Track open/collapsed state for each menu group
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    dashboard: true,
    trucks: true,
    locations: true,
    financials: true,
    messaging: true,
    system: false
  });

  // Site-wide nav order state (Firestore persisted)
  const [siteWideOrder, setSiteWideOrder] = useState<SidebarNavOrderConfig | null>(() =>
    sidebarNavOrderService.getCachedOrder('admin_sidebar_nav')
  );
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [draftOrder, setDraftOrder] = useState<SidebarNavOrderConfig | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [dragState, setDragState] = useState<AdminDragState>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = sidebarNavOrderService.subscribeToSiteWideOrder(
      'admin_sidebar_nav',
      (config) => {
        setSiteWideOrder(config);
      },
      (err) => {
        console.error('Failed to subscribe to admin sidebar order:', err);
      }
    );
    return () => unsubscribe();
  }, []);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const canonicalNavGroups: NavGroup[] = useMemo(() => [
    {
      id: 'dashboard',
      sectionKey: 'dashboard',
      title: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
      colorClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200/80 dark:border-indigo-500/20',
      items: [
        { id: 'dashboard', label: 'Operations Overview', shortDesc: 'Triage, RFPs & Live Pulse', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'all-apps', label: 'All Apps', shortDesc: '21-Module App Launchpad', icon: <Grid className="w-4 h-4" />, badge: 21 },
        { id: 'foodie-portal', label: 'Foodie Portal Manager', shortDesc: 'Toggle Beta Features & Tabs', icon: <Sparkles className="w-4 h-4" />, badge: 'Beta' },
        { id: 'mobile-builder', label: 'Mobile Site Builder (/m)', shortDesc: 'Drag & Drop Phone Physics', icon: <Smartphone className="w-4 h-4" />, badge: 'New' },
        { id: 'activity-stream', label: 'Recent Activity Stream', shortDesc: 'Chronological Audit Logs', icon: <Activity className="w-4 h-4" /> },
        { id: 'analytics', label: 'SEO & Search Terms', shortDesc: 'Keywords & Impressions', icon: <Globe className="w-4 h-4" /> },
        { id: 'visitor-log', label: 'Visitor Telemetry', shortDesc: 'Live Visitor & Maps Events', icon: <Globe className="w-4 h-4" /> },
        { id: 'bugs', label: 'Bug Telemetry', shortDesc: 'Exception Error Audits', icon: <ShieldAlert className="w-4 h-4" /> }
      ]
    },
    {
      id: 'trucks',
      sectionKey: 'trucks',
      title: 'Trucks',
      icon: <Truck className="w-4 h-4" />,
      colorClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/20',
      items: [
        { id: 'trucks', label: 'Food Trucks Directory', shortDesc: 'Fleet CRUD & Approvals', icon: <Truck className="w-4 h-4" />, badge: trucksCount },
        { id: 'classifieds', label: 'Classifieds Marketplace', shortDesc: 'Trucks & Equipment For Sale', icon: <Tag className="w-4 h-4" />, badge: 'New' },
        { id: 'trading-cards', label: 'Trading Card Studio', shortDesc: '3D Collector Cards & Rules', icon: <Layers className="w-4 h-4" />, badge: 'New' },
        { id: 'ghost-studio', label: 'Ghost Trucks & Hubs', shortDesc: 'Unclaimed Listings, Import & Archive', icon: <Globe className="w-4 h-4" />, badge: 'New' },
        { id: 'qr-studio', label: 'Window QR Sign Studio', shortDesc: 'Window Posters & Links', icon: <QrCode className="w-4 h-4" /> },
        { id: 'location-managers', label: 'Host Managers', shortDesc: 'Property Host Directory', icon: <Users className="w-4 h-4" /> },
        { id: 'crm-marketing', label: 'Master CRM', shortDesc: 'Audience & Campaign Rules', icon: <Users className="w-4 h-4" /> }
      ]
    },
    {
      id: 'locations',
      sectionKey: 'locations',
      title: 'Locations',
      icon: <MapPin className="w-4 h-4" />,
      colorClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/20',
      items: [
        { id: 'locations', label: 'Authorized Hubs', shortDesc: 'City Hubs & Zone Maps', icon: <MapPin className="w-4 h-4" />, badge: locationsCount },
        { id: 'tax-diagnostic', label: 'WA DOR Tax Sync', shortDesc: 'Department of Revenue Sync', icon: <Calculator className="w-4 h-4" /> }
      ]
    },
    {
      id: 'financials',
      sectionKey: 'financials',
      title: 'Financials',
      icon: <DollarSign className="w-4 h-4" />,
      colorClass: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200/80 dark:border-teal-500/20',
      items: [
        { id: 'ledger', label: 'Financial Ledger', shortDesc: 'Payouts & Stripe Vault', icon: <DollarSign className="w-4 h-4" /> },
        { id: 'integrations', label: 'Square & Tax APIs', shortDesc: 'POS Tokens & Tax Sync', icon: <CreditCard className="w-4 h-4" /> }
      ]
    },
    {
      id: 'messaging',
      sectionKey: 'messaging',
      title: 'Messaging',
      icon: <MessageSquare className="w-4 h-4" />,
      colorClass: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200/80 dark:border-sky-500/20',
      items: [
        { id: 'catering', label: 'Catering Dispatch', shortDesc: 'RFP Proposals & Vendor Bids', icon: <UtensilsCrossed className="w-4 h-4" />, badge: rfpCount },
        { id: 'email-studio', label: 'Email Template Studio', shortDesc: 'Drag & Drop Gallery (13)', icon: <Mail className="w-4 h-4" />, badge: 13 },
        { id: 'messaging-gateway', label: 'Email & SMS Gateway', shortDesc: 'Nodemailer & Twilio Proxy', icon: <Server className="w-4 h-4" /> }
      ]
    },
    {
      id: 'system',
      sectionKey: 'system',
      title: 'System & CMS',
      icon: <Settings className="w-4 h-4" />,
      colorClass: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200/80 dark:border-purple-500/20',
      items: [
        { id: 'users', label: 'User RBAC Matrix', shortDesc: 'Permissions & Accounts', icon: <Users className="w-4 h-4" />, badge: usersCount },
        { id: 'login-history', label: 'Auth History Audit', shortDesc: 'Timestamps & IPs', icon: <History className="w-4 h-4" /> },
        { id: 'overrides', label: 'Master Overrides', shortDesc: 'Emergency Locks', icon: <Key className="w-4 h-4" /> },
        { id: 'system', label: 'System Settings', shortDesc: 'Global Config Flags', icon: <Settings className="w-4 h-4" /> },
        { id: 'cms-studio', label: 'Site Copy CMS', shortDesc: 'Inline Page Text', icon: <FileText className="w-4 h-4" /> },
        { id: 'seo-cms', label: 'SEO CMS Studio', shortDesc: 'Meta Tags & OpenGraph', icon: <Globe className="w-4 h-4" /> }
      ]
    }
  ], [trucksCount, locationsCount, usersCount, rfpCount]);

  const activeOrderConfig = isEditingOrder ? draftOrder : siteWideOrder;

  const navGroups = useMemo(
    () => applySidebarNavOrder(canonicalNavGroups, activeOrderConfig),
    [canonicalNavGroups, activeOrderConfig]
  );

  // Auto-expand group if active tab belongs to it
  useEffect(() => {
    for (const group of navGroups) {
      if (group.items.some((item) => item.id === activeTab)) {
        setOpenGroups((prev) => (prev[group.id] ? prev : { ...prev, [group.id]: true }));
      }
    }
  }, [activeTab, navGroups]);

  const handleSelectTab = (tabId: string) => {
    if (isEditingOrder) return;
    onTabChange(tabId);
    setIsMobileOpen(false);
  };

  const handleStartEditingOrder = () => {
    setDraftOrder(extractSidebarNavOrder(navGroups, siteWideOrder));
    setIsEditingOrder(true);
    setEditingFieldKey(null);
    setOrderFeedback(null);
    setSearchQuery('');
    // Expand all groups so Super Admin can see, rename, and reorder every nav bar item
    const allOpen: Record<string, boolean> = {};
    for (const group of navGroups) {
      allOpen[group.id] = true;
    }
    setOpenGroups(allOpen);
  };

  const handleCancelEditingOrder = () => {
    setIsEditingOrder(false);
    setDraftOrder(null);
    setEditingFieldKey(null);
    setDragState(null);
    setDragOverTarget(null);
    setOrderFeedback(null);
  };

  const updateDraftFromGroups = (nextGroups: NavGroup[]) => {
    setDraftOrder((prev) => extractSidebarNavOrder(nextGroups, prev || siteWideOrder));
    setOrderFeedback(null);
  };

  const handleUpdateGroupTitle = (sectionKey: string, title: string) => {
    setDraftOrder((prev) => {
      const base = prev || extractSidebarNavOrder(navGroups, siteWideOrder);
      return setSectionLabelInConfig(base, sectionKey, title);
    });
    setOrderFeedback(null);
  };

  const handleUpdateItemText = (itemId: string, patch: { label?: string; description?: string }) => {
    setDraftOrder((prev) => {
      const base = prev || extractSidebarNavOrder(navGroups, siteWideOrder);
      return setItemOverrideInConfig(base, itemId, patch);
    });
    setOrderFeedback(null);
  };

  const moveGroup = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= navGroups.length) return;
    const next = [...navGroups];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateDraftFromGroups(next);
  };

  const moveNavItem = (sectionKey: string, itemIndex: number, direction: 'up' | 'down') => {
    const next = navGroups.map((group) => {
      if (group.sectionKey !== sectionKey) return group;
      const target = direction === 'up' ? itemIndex - 1 : itemIndex + 1;
      if (target < 0 || target >= group.items.length) return group;
      const nextItems = [...group.items];
      const [moved] = nextItems.splice(itemIndex, 1);
      nextItems.splice(target, 0, moved);
      return { ...group, items: nextItems };
    });
    updateDraftFromGroups(next);
  };

  const handleDropOnGroup = (targetSectionKey: string) => {
    if (!dragState) return;
    if (dragState.kind === 'group') {
      if (dragState.sectionKey === targetSectionKey) return;
      const fromIdx = navGroups.findIndex((g) => g.sectionKey === dragState.sectionKey);
      const toIdx = navGroups.findIndex((g) => g.sectionKey === targetSectionKey);
      if (fromIdx === -1 || toIdx === -1) return;
      const next = [...navGroups];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      updateDraftFromGroups(next);
    } else if (dragState.kind === 'item') {
      let movedItem: NavSubItem | null = null;
      const withoutItem = navGroups.map((g) => {
        if (g.sectionKey !== dragState.sectionKey) return g;
        const found = g.items.find((i) => i.id === dragState.itemId);
        if (found) {
          movedItem = found;
          return { ...g, items: g.items.filter((i) => i.id !== dragState.itemId) };
        }
        return g;
      });
      if (!movedItem) return;
      const next = withoutItem.map((g) =>
        g.sectionKey === targetSectionKey ? { ...g, items: [...g.items, movedItem!] } : g
      );
      updateDraftFromGroups(next);
    }
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleDropOnItem = (targetSectionKey: string, targetItemId: string) => {
    if (!dragState || dragState.kind !== 'item' || dragState.itemId === targetItemId) return;

    let movedItem: NavSubItem | null = null;
    const withoutItem = navGroups.map((g) => {
      if (g.sectionKey !== dragState.sectionKey) return g;
      const found = g.items.find((i) => i.id === dragState.itemId);
      if (found) {
        movedItem = found;
        return { ...g, items: g.items.filter((i) => i.id !== dragState.itemId) };
      }
      return g;
    });
    if (!movedItem) return;

    const next = withoutItem.map((g) => {
      if (g.sectionKey !== targetSectionKey) return g;
      const targetIdx = g.items.findIndex((i) => i.id === targetItemId);
      const nextItems = [...g.items];
      if (targetIdx === -1) {
        nextItems.push(movedItem!);
      } else {
        nextItems.splice(targetIdx, 0, movedItem!);
      }
      return { ...g, items: nextItems };
    });
    updateDraftFromGroups(next);
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleSaveSiteWideOrder = async () => {
    setIsSavingOrder(true);
    setOrderFeedback(null);
    try {
      const configToSave = extractSidebarNavOrder(navGroups, draftOrder || siteWideOrder);
      const saved = await sidebarNavOrderService.saveSiteWideOrder('admin_sidebar_nav', configToSave);
      setSiteWideOrder(saved);
      setDraftOrder(null);
      setEditingFieldKey(null);
      setIsEditingOrder(false);
      setOrderFeedback({
        type: 'success',
        message: 'Nav order, names & descriptions saved site-wide.'
      });
    } catch (err) {
      console.error('Failed to save admin sidebar nav order:', err);
      setOrderFeedback({
        type: 'error',
        message: 'Failed to save default nav settings to Firestore. Please try again.'
      });
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleResetSiteWideOrder = async () => {
    setIsSavingOrder(true);
    setOrderFeedback(null);
    try {
      await sidebarNavOrderService.resetSiteWideOrder('admin_sidebar_nav');
      setSiteWideOrder(null);
      setDraftOrder(null);
      setEditingFieldKey(null);
      setIsEditingOrder(false);
      setOrderFeedback({
        type: 'success',
        message: 'Restored default nav order & labels site-wide.'
      });
    } catch (err) {
      console.error('Failed to reset admin sidebar nav order:', err);
      setOrderFeedback({
        type: 'error',
        message: 'Failed to reset site-wide nav settings. Please try again.'
      });
    } finally {
      setIsSavingOrder(false);
    }
  };

  return (
    <aside
      className={`bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-2xl shadow-xs transition-all duration-300 flex-col justify-between shrink-0 hidden lg:flex sticky top-24 ${
        isRailCollapsed ? 'w-20' : 'w-68'
      }`}
    >
      {/* Sidebar Header & Quick Search */}
      <div className="p-3.5 space-y-3 shrink-0 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center justify-between px-1">
          {!isRailCollapsed && (
            <div className="flex items-center space-x-2 truncate">
              <div className="p-1.5 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="truncate">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider truncate">Master Admin</h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Site Administration</p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsRailCollapsed(!isRailCollapsed)}
            className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl transition cursor-pointer ml-auto"
            title={isRailCollapsed ? 'Expand Sidebar Navigation' : 'Collapse to Iconic Rail'}
          >
            {isRailCollapsed ? <PanelLeftOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Search Bar */}
        {!isRailCollapsed || isMobileOpen ? (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              disabled={isEditingOrder}
              placeholder={isEditingOrder ? 'Finish reordering to search...' : 'Search admin tools...'}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 font-medium disabled:opacity-50"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsRailCollapsed(false)}
            className="w-full py-2 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl flex justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
            title="Search Admin Tools"
          >
            <Search className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </button>
        )}
      </div>

      {/* Collapsible Menu Groups List with iOS Touch Scrolling */}
      <div
        className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-2.5 max-h-[calc(100vh-230px)] max-lg:max-h-[calc(100dvh-180px)] pr-1.5 custom-scrollbar"
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      >
        {/* Super Admin Site-Wide Default Nav Order Controls */}
        {canEditSiteWideOrder && (!isRailCollapsed || isMobileOpen) && (
          <div className="space-y-1.5">
            {!isEditingOrder ? (
              <button
                type="button"
                onClick={handleStartEditingOrder}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/90 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 text-[11px] font-semibold transition cursor-pointer"
                title="Reorder or rename sidebar sections, menu names & descriptions site-wide"
              >
                <span className="flex items-center gap-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Edit Nav Order &amp; Names</span>
                </span>
                <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/25 font-bold">
                  Site-Wide
                </span>
              </button>
            ) : (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/35 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    Editing Default Nav
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelEditingOrder}
                    disabled={isSavingOrder}
                    className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-amber-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
                    title="Cancel editing"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-snug">
                  Drag or use arrows to reorder, click the pencil icon to rename or edit descriptions, then save site-wide.
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveSiteWideOrder}
                    disabled={isSavingOrder}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingOrder ? 'Saving...' : 'Save Site-Wide'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetSiteWideOrder}
                    disabled={isSavingOrder}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold border border-slate-200 dark:border-slate-700 transition cursor-pointer disabled:opacity-50"
                    title="Reset to system default order site-wide"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            )}

            {orderFeedback && (
              <div
                role="alert"
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[11px] font-semibold border ${
                  orderFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {orderFeedback.type === 'success' ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="leading-tight">{orderFeedback.message}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setOrderFeedback(null)}
                  className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                  aria-label="Dismiss alert"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {navGroups.map((group, groupIndex) => {
          const isOpen = isEditingOrder ? true : openGroups[group.id];
          const filteredItems = isEditingOrder
            ? group.items
            : group.items.filter((item) => {
                if (!searchQuery.trim()) return true;
                const q = searchQuery.toLowerCase();
                return item.label.toLowerCase().includes(q) || item.shortDesc.toLowerCase().includes(q);
              });

          if (!isEditingOrder && filteredItems.length === 0) return null;

          const isGroupDragOver = isEditingOrder && dragOverTarget === `group:${group.sectionKey}`;
          const isEditingThisGroup = editingFieldKey === `group:${group.sectionKey}`;

          return (
            <div
              key={group.id}
              draggable={isEditingOrder && !editingFieldKey}
              onDragStart={(e) => {
                if (!isEditingOrder || editingFieldKey) return;
                e.stopPropagation();
                setDragState({ kind: 'group', sectionKey: group.sectionKey });
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                if (!isEditingOrder || !dragState) return;
                e.preventDefault();
                setDragOverTarget(`group:${group.sectionKey}`);
              }}
              onDrop={(e) => {
                if (!isEditingOrder) return;
                e.preventDefault();
                e.stopPropagation();
                handleDropOnGroup(group.sectionKey);
              }}
              onDragEnd={() => {
                setDragState(null);
                setDragOverTarget(null);
              }}
              className={`space-y-1 rounded-xl transition-all ${
                isGroupDragOver
                  ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 p-1'
                  : isEditingOrder
                    ? 'border border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-950/40 p-1'
                    : ''
              }`}
            >
              {/* Accordion Group Header */}
              {!isRailCollapsed || isMobileOpen ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => !isEditingOrder && toggleGroup(group.id)}
                      className={`flex-1 min-w-0 flex items-center justify-between px-2 py-1.5 rounded-xl transition text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${
                        isEditingOrder
                          ? 'cursor-grab active:cursor-grabbing text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-slate-800/40'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center space-x-2 min-w-0">
                        {isEditingOrder && <GripVertical className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />}
                        <span className={`p-1 rounded-lg border shrink-0 ${group.colorClass}`}>
                          {group.icon}
                        </span>
                        <span className="truncate">{group.title}</span>
                      </div>
                      {!isEditingOrder &&
                        (isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        ))}
                    </button>

                    {isEditingOrder && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFieldKey(isEditingThisGroup ? null : `group:${group.sectionKey}`)
                          }
                          className={`p-1 rounded-lg transition cursor-pointer ${
                            isEditingThisGroup
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300'
                          }`}
                          title="Edit section name"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveGroup(groupIndex, 'up')}
                          disabled={groupIndex === 0}
                          className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move group up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveGroup(groupIndex, 'down')}
                          disabled={groupIndex === navGroups.length - 1}
                          className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move group down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditingOrder && isEditingThisGroup && (
                    <div className="px-1.5 pb-1 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={group.title}
                        maxLength={80}
                        onChange={(e) => handleUpdateGroupTitle(group.sectionKey, e.target.value)}
                        placeholder="Section title..."
                        className="flex-1 min-w-0 bg-white dark:bg-slate-950 border border-amber-400 dark:border-amber-500/50 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setEditingFieldKey(null)}
                        className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black cursor-pointer shrink-0"
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex justify-center py-1">
                  <span className={`p-1.5 rounded-xl border ${group.colorClass}`} title={group.title}>
                    {group.icon}
                  </span>
                </div>
              )}

              {/* Sub-items List (Rendered if Group is Open) */}
              {(isOpen || isRailCollapsed) && (
                <div className="space-y-1 pl-1">
                  {filteredItems.map((subItem, itemIndex) => {
                    const isActive = subItem.id === activeTab;
                    const isItemDragOver = isEditingOrder && dragOverTarget === `item:${subItem.id}`;
                    const isEditingThisItem = editingFieldKey === `item:${subItem.id}`;

                    return (
                      <div
                        key={subItem.id}
                        draggable={isEditingOrder && !editingFieldKey}
                        onDragStart={(e) => {
                          if (!isEditingOrder || editingFieldKey) return;
                          e.stopPropagation();
                          setDragState({ kind: 'item', sectionKey: group.sectionKey, itemId: subItem.id });
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          if (!isEditingOrder || !dragState || dragState.kind !== 'item') return;
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverTarget(`item:${subItem.id}`);
                        }}
                        onDrop={(e) => {
                          if (!isEditingOrder || !dragState || dragState.kind !== 'item') return;
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropOnItem(group.sectionKey, subItem.id);
                        }}
                        onDragEnd={() => {
                          setDragState(null);
                          setDragOverTarget(null);
                        }}
                        className={`space-y-1 rounded-xl transition-all ${
                          isItemDragOver ? 'ring-1 ring-amber-400 bg-amber-500/15' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleSelectTab(subItem.id)}
                            className={`flex-1 min-w-0 flex items-center transition rounded-xl ${
                              isEditingOrder ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                            } ${
                              isRailCollapsed && !isMobileOpen ? 'justify-center p-2.5' : 'justify-between px-2.5 py-2 min-h-[42px]'
                            } ${
                              isActive && !isEditingOrder
                                ? 'bg-indigo-600 text-white font-bold shadow-sm shadow-indigo-600/20'
                                : isEditingOrder
                                  ? 'bg-white dark:bg-slate-900/90 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/40'
                                  : 'hover:bg-slate-100/90 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/70'
                            }`}
                            title={`${subItem.label} — ${subItem.shortDesc}`}
                          >
                            <div className={`flex items-center min-w-0 ${isRailCollapsed && !isMobileOpen ? 'justify-center' : 'space-x-2.5 truncate'}`}>
                              {isEditingOrder && (!isRailCollapsed || isMobileOpen) && (
                                <GripVertical className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                              )}
                              <div className={`p-1.5 rounded-lg shrink-0 ${
                                isActive && !isEditingOrder
                                  ? 'bg-white/15 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70'
                              }`}>
                                {subItem.icon}
                              </div>

                              {(!isRailCollapsed || isMobileOpen) && (
                                <div className="truncate text-left">
                                  <span className="text-xs block truncate leading-tight font-bold">{subItem.label}</span>
                                  <span className={`text-[10px] block truncate font-normal ${isActive && !isEditingOrder ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                                    {subItem.shortDesc}
                                  </span>
                                </div>
                              )}
                            </div>

                            {!isEditingOrder && (!isRailCollapsed || isMobileOpen) && subItem.badge !== undefined && (
                              <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold shrink-0 ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}>
                                {subItem.badge}
                              </span>
                            )}
                          </button>

                          {isEditingOrder && (!isRailCollapsed || isMobileOpen) && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingFieldKey(isEditingThisItem ? null : `item:${subItem.id}`)
                                }
                                className={`p-1 rounded transition cursor-pointer ${
                                  isEditingThisItem
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300'
                                }`}
                                title="Edit menu name & description"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <div className="flex flex-col gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => moveNavItem(group.sectionKey, itemIndex, 'up')}
                                  disabled={itemIndex === 0}
                                  className="p-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  title="Move item up"
                                >
                                  <ChevronUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveNavItem(group.sectionKey, itemIndex, 'down')}
                                  disabled={itemIndex === filteredItems.length - 1}
                                  className="p-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  title="Move item down"
                                >
                                  <ChevronDown className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {isEditingOrder && isEditingThisItem && (!isRailCollapsed || isMobileOpen) && (
                          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-amber-300 dark:border-amber-500/40 space-y-1.5">
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-0.5">
                                Menu Name
                              </label>
                              <input
                                type="text"
                                value={subItem.label}
                                maxLength={80}
                                onChange={(e) => handleUpdateItemText(subItem.id, { label: e.target.value })}
                                placeholder="Menu item name..."
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-amber-500 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                                autoFocus
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                                Description
                              </label>
                              <input
                                type="text"
                                value={subItem.shortDesc}
                                maxLength={200}
                                onChange={(e) => handleUpdateItemText(subItem.id, { description: e.target.value })}
                                placeholder="Short description..."
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-amber-500 rounded-lg px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none"
                              />
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => setEditingFieldKey(null)}
                                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black cursor-pointer"
                              >
                                Done
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Sidebar Footer Indicator */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-950/60 rounded-b-2xl shrink-0">
        {!isRailCollapsed || isMobileOpen ? (
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="font-medium">Admin Mode Active</span>
            </span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">Online</span>
          </div>
        ) : (
          <div className="flex justify-center text-emerald-600 dark:text-emerald-400">
            <Check className="w-4 h-4" />
          </div>
        )}
      </div>
    </aside>
  );
};

