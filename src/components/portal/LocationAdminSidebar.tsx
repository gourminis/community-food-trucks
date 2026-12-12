import React, { useState, useEffect, useMemo } from 'react';
import { 
  Clock, 
  MapPin, 
  Calendar, 
  ShieldCheck, 
  DollarSign, 
  ChevronDown, 
  ChevronUp,
  ChevronRight, 
  Search, 
  PanelLeftClose, 
  PanelLeftOpen, 
  Zap, 
  SlidersHorizontal, 
  Calculator, 
  CreditCard, 
  Receipt,
  Layers,
  Sparkles,
  Building2,
  FileSpreadsheet,
  Tag,
  X,
  ArrowUpDown,
  GripVertical,
  Save,
  RotateCcw,
  Check,
  AlertTriangle,
  Pencil
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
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
  badgeColor?: string;
}

export interface NavGroup {
  id: string;
  title: string;
  icon: React.ReactNode;
  colorClass: string;
  items: NavSubItem[];
}

export interface LocationAdminSidebarProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  pendingCount?: number;
  locationsCount?: number;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const LocationAdminSidebar: React.FC<LocationAdminSidebarProps> = ({
  activeTab,
  onTabChange,
  pendingCount = 0,
  locationsCount = 0,
  isMobileOpen = false,
  onCloseMobile
}) => {
  const { designVariant } = useTheme();
  const { isSuperAdmin, isRealSuperAdmin } = useAuth();
  const canEditSiteWideOrder = Boolean(isSuperAdmin || isRealSuperAdmin);
  const [isRailCollapsed, setIsRailCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navScrollRef = React.useRef<HTMLDivElement>(null);
  const savedScrollTopRef = React.useRef<number>(0);

  const [savedSiteWideOrder, setSavedSiteWideOrder] = useState<SidebarNavOrderConfig | null>(() =>
    sidebarNavOrderService.getCachedOrder('location_admin_sidebar_nav')
  );
  const [isReorderingNav, setIsReorderingNav] = useState(false);
  const [draftOrderConfig, setDraftOrderConfig] = useState<SidebarNavOrderConfig | null>(null);
  const [isSavingNavOrder, setIsSavingNavOrder] = useState(false);
  const [navOrderFeedback, setNavOrderFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [dragState, setDragState] = useState<
    | { kind: 'section'; sectionKey: string }
    | { kind: 'item'; sectionKey: string; itemId: string }
    | null
  >(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = sidebarNavOrderService.subscribeToSiteWideOrder(
      'location_admin_sidebar_nav',
      (config) => {
        setSavedSiteWideOrder(config);
      },
      (err) => {
        console.warn('Location admin sidebar nav order sync warning:', err);
      }
    );
    return () => unsubscribe();
  }, []);

  React.useEffect(() => {
    if (navScrollRef.current) {
      navScrollRef.current.scrollTop = savedScrollTopRef.current;
    }
  }, [activeTab]);

  React.useEffect(() => {
    if (isMobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isMobileOpen]);

  // Accordion Group Open/Closed states
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    shifts: true,
    spots: true,
    compliance: true,
    financials: false
  });

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const navGroups: NavGroup[] = [
    {
      id: 'shifts',
      title: 'Shifts & Inquiries',
      icon: <Clock className="w-4 h-4" />,
      colorClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800',
      items: [
        {
          id: 'inbox',
          label: 'Requests Inbox',
          shortDesc: 'Approve & manage shift requests',
          icon: <Clock className="w-4 h-4 text-indigo-500" />,
          badge: pendingCount > 0 ? pendingCount : undefined,
          badgeColor: 'bg-amber-500 text-white font-bold'
        },
        {
          id: 'blocks',
          label: 'Weekly Shift Calendar',
          shortDesc: 'Master spot roster & schedule',
          icon: <Calendar className="w-4 h-4 text-indigo-500" />
        }
      ]
    },
    {
      id: 'spots',
      title: 'Spots & Locations',
      icon: <MapPin className="w-4 h-4" />,
      colorClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
      items: [
        {
          id: 'hubs',
          label: 'Locations & Stalls Console',
          shortDesc: 'Directory, satellite stalls & gates',
          icon: <Building2 className="w-4 h-4 text-emerald-500" />,
          badge: locationsCount > 0 ? locationsCount : undefined,
          badgeColor: 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
        },
        {
          id: 'perks',
          label: 'Sponsored Perks',
          shortDesc: 'Coupons & employee discounts',
          icon: <Tag className="w-4 h-4 text-emerald-500" />
        },
        {
          id: 'spot_fees',
          label: 'Spot Fee Management',
          shortDesc: 'Daily pricing & spot tiers',
          icon: <DollarSign className="w-4 h-4 text-emerald-500" />
        }
      ]
    },
    {
      id: 'compliance',
      title: 'Compliance & Rules',
      icon: <ShieldCheck className="w-4 h-4" />,
      colorClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800',
      items: [
        {
          id: 'compliance',
          label: 'Site Standards & Permits',
          shortDesc: 'Ordinances & inspection logs',
          icon: <ShieldCheck className="w-4 h-4 text-blue-500" />
        },
        {
          id: 'tax_lookup',
          label: 'WA Sales Tax Lookup',
          shortDesc: 'City & county DOR rate tool',
          icon: <Calculator className="w-4 h-4 text-blue-500" />
        }
      ]
    },
    {
      id: 'financials',
      title: 'Financials & Ledger',
      icon: <Receipt className="w-4 h-4" />,
      colorClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
      items: [
        {
          id: 'ledger',
          label: 'Financial Ledger',
          shortDesc: 'Payouts, fees & transactions',
          icon: <Receipt className="w-4 h-4 text-amber-500" />
        },
        {
          id: 'billing',
          label: 'Driver Billing Portal',
          shortDesc: 'Cards, subscriptions & billing',
          icon: <CreditCard className="w-4 h-4 text-amber-500" />
        }
      ]
    }
  ];

  const canonicalSections = useMemo(
    () => navGroups.map((group) => ({ ...group, sectionKey: group.id })),
    [pendingCount, locationsCount]
  );

  const orderedGroups = useMemo(
    () =>
      applySidebarNavOrder(
        canonicalSections,
        isReorderingNav ? draftOrderConfig : savedSiteWideOrder
      ),
    [canonicalSections, isReorderingNav, draftOrderConfig, savedSiteWideOrder]
  );

  const showNavFeedback = (type: 'success' | 'error', message: string) => {
    setNavOrderFeedback({ type, message });
    setTimeout(() => {
      setNavOrderFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const handleStartReordering = () => {
    const currentEffective = applySidebarNavOrder(canonicalSections, savedSiteWideOrder);
    setDraftOrderConfig(extractSidebarNavOrder(currentEffective, savedSiteWideOrder));
    setEditingFieldKey(null);
    setNavOrderFeedback(null);
    setOpenGroups({ shifts: true, spots: true, compliance: true, financials: true });
    setIsReorderingNav(true);
  };

  const handleCancelReordering = () => {
    setIsReorderingNav(false);
    setDraftOrderConfig(null);
    setEditingFieldKey(null);
    setDragState(null);
    setDragOverTarget(null);
  };

  const updateDraftFromGroups = (nextGroups: typeof orderedGroups) => {
    setDraftOrderConfig((prev) => extractSidebarNavOrder(nextGroups, prev || savedSiteWideOrder));
  };

  const handleUpdateGroupTitle = (sectionKey: string, title: string) => {
    setDraftOrderConfig((prev) => {
      const base = prev || extractSidebarNavOrder(orderedGroups, savedSiteWideOrder);
      return setSectionLabelInConfig(base, sectionKey, title);
    });
  };

  const handleUpdateItemText = (itemId: string, patch: { label?: string; description?: string }) => {
    setDraftOrderConfig((prev) => {
      const base = prev || extractSidebarNavOrder(orderedGroups, savedSiteWideOrder);
      return setItemOverrideInConfig(base, itemId, patch);
    });
  };

  const handleMoveGroup = (groupIndex: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? groupIndex - 1 : groupIndex + 1;
    if (targetIndex < 0 || targetIndex >= orderedGroups.length) return;
    const next = [...orderedGroups];
    const [moved] = next.splice(groupIndex, 1);
    next.splice(targetIndex, 0, moved);
    updateDraftFromGroups(next);
  };

  const handleMoveItem = (groupId: string, itemIndex: number, direction: 'up' | 'down') => {
    const next = orderedGroups.map((group) => {
      if (group.sectionKey !== groupId) return group;
      const targetIndex = direction === 'up' ? itemIndex - 1 : itemIndex + 1;
      if (targetIndex < 0 || targetIndex >= group.items.length) return group;
      const nextItems = [...group.items];
      const [moved] = nextItems.splice(itemIndex, 1);
      nextItems.splice(targetIndex, 0, moved);
      return { ...group, items: nextItems };
    });
    updateDraftFromGroups(next);
  };

  const handleDropOnGroup = (targetGroupId: string) => {
    if (!dragState) return;
    if (dragState.kind === 'section') {
      if (dragState.sectionKey === targetGroupId) return;
      const fromIdx = orderedGroups.findIndex((g) => g.sectionKey === dragState.sectionKey);
      const toIdx = orderedGroups.findIndex((g) => g.sectionKey === targetGroupId);
      if (fromIdx === -1 || toIdx === -1) return;
      const next = [...orderedGroups];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      updateDraftFromGroups(next);
    } else if (dragState.kind === 'item') {
      let movedItem: NavSubItem | null = null;
      const withoutItem = orderedGroups.map((g) => {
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
        g.sectionKey === targetGroupId ? { ...g, items: [...g.items, movedItem!] } : g
      );
      updateDraftFromGroups(next);
    }
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleDropOnItem = (targetGroupId: string, targetItemId: string) => {
    if (!dragState || dragState.kind !== 'item') return;
    if (dragState.itemId === targetItemId) return;

    let movedItem: NavSubItem | null = null;
    const withoutItem = orderedGroups.map((g) => {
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
      if (g.sectionKey !== targetGroupId) return g;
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
    const payload = draftOrderConfig || extractSidebarNavOrder(orderedGroups, savedSiteWideOrder);
    setIsSavingNavOrder(true);
    setNavOrderFeedback(null);
    try {
      const saved = await sidebarNavOrderService.saveSiteWideOrder('location_admin_sidebar_nav', payload);
      setSavedSiteWideOrder(saved);
      setIsReorderingNav(false);
      setDraftOrderConfig(null);
      setEditingFieldKey(null);
      showNavFeedback('success', 'Saved site-wide nav order, names & descriptions.');
    } catch (err) {
      console.error('Failed to save location admin sidebar site-wide order:', err);
      showNavFeedback('error', 'Failed to save site-wide nav settings. Check permissions and retry.');
    } finally {
      setIsSavingNavOrder(false);
    }
  };

  const handleResetSiteWideOrder = async () => {
    setIsSavingNavOrder(true);
    setNavOrderFeedback(null);
    try {
      await sidebarNavOrderService.resetSiteWideOrder('location_admin_sidebar_nav');
      setSavedSiteWideOrder(null);
      setDraftOrderConfig(extractSidebarNavOrder(canonicalSections));
      setEditingFieldKey(null);
      showNavFeedback('success', 'Reset site-wide nav order & labels to system default.');
    } catch (err) {
      console.error('Failed to reset location admin sidebar site-wide order:', err);
      showNavFeedback('error', 'Failed to reset site-wide nav settings. Please try again.');
    } finally {
      setIsSavingNavOrder(false);
    }
  };

  // Filter groups based on search query
  const filteredGroups = orderedGroups.map(group => {
    const matchingItems = group.items.filter(
      item => 
        item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.shortDesc.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return { ...group, items: matchingItems };
  }).filter(group => group.items.length > 0 || searchQuery === '' || isReorderingNav);

  if (designVariant === 'variation5') {
    const orderedV5Groups = orderedGroups;
    const v5NavigationItems = orderedV5Groups[0]?.items.map((item) => ({
      id: item.id,
      label: item.label,
      badge: item.badge
    })) || [];
    const v5PropertyItems = orderedV5Groups.slice(1).flatMap((g) =>
      g.items.map((item) => ({
        id: item.id,
        label: item.label,
        badge: item.badge
      }))
    );

    return (
      <>
        {isMobileOpen && (
          <div
            className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-xs lg:hidden transition-opacity duration-300"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
        )}
        <aside
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
          className={`v5-theme-scope fixed top-0 bottom-0 left-0 z-[70] flex flex-col border-r border-[var(--v5-border)] bg-[var(--v5-sidebar-bg)] p-6 transition-[width,transform] duration-300 shrink-0 select-none
            ${isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}
            w-72 max-w-[85vw] h-[100dvh] max-lg:pb-[env(safe-area-inset-bottom,0px)] lg:max-w-none lg:w-[280px] lg:sticky lg:top-16 lg:bottom-auto lg:self-start lg:shrink-0 lg:z-30 lg:h-[calc(100vh-4rem)] overflow-y-auto overscroll-contain [overflow-anchor:none]
          `}
        >
          {onCloseMobile && (
            <div className="flex items-center justify-between mb-6 lg:hidden">
              <span className="v5-label !mb-0">Location Admin</span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="Close navigation sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="mb-8">
            <span className="v5-label mb-3">Navigation</span>
            <div className="flex flex-col gap-1">
              {v5NavigationItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onTabChange(item.id);
                      if (onCloseMobile) onCloseMobile();
                    }}
                    className={`v5-nav-item ${isActive ? 'active' : ''}`}
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="v5-badge">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-8">
            <span className="v5-label mb-3">Property Management</span>
            <div className="flex flex-col gap-1">
              {v5PropertyItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onTabChange(item.id);
                      if (onCloseMobile) onCloseMobile();
                    }}
                    className={`v5-nav-item ${isActive ? 'active' : ''}`}
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="v5-badge">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto pt-6 border-t border-[var(--v5-border)]">
            <span className="v5-label mb-2">System Status</span>
            <div className="text-[11px] opacity-60 leading-relaxed">
              All hubs synced to Firestore.<br />
              {locationsCount} Registered Hubs Active.
            </div>
          </div>
        </aside>
      </>
    );
  }

  return (
    <>
      {/* Mobile Off-Canvas Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-xs lg:hidden transition-opacity duration-300"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside 
        className={`fixed top-0 bottom-0 left-0 z-[70] flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-[width,transform] duration-300 shrink-0 select-none
          ${isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}
          w-72 max-w-[85vw] h-[100dvh] max-lg:pb-[env(safe-area-inset-bottom,0px)] lg:max-w-none lg:sticky lg:top-16 lg:bottom-auto lg:self-start lg:shrink-0 lg:z-30 lg:h-[calc(100vh-4rem)]
          ${isRailCollapsed ? 'lg:w-20' : 'lg:w-64 xl:w-72'}
        `}
      >
        {/* Sidebar Header Lockup */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          {!isRailCollapsed ? (
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="truncate">
                <div className="text-xs font-black tracking-wide text-slate-900 dark:text-white uppercase truncate">
                  Location Admin
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Property Host Portal
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-sm">
              <MapPin className="w-5 h-5" />
            </div>
          )}

          <div className="flex items-center gap-1">
            {/* Desktop Rail Toggle */}
            <button
              type="button"
              onClick={() => setIsRailCollapsed(!isRailCollapsed)}
              className="hidden lg:flex p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title={isRailCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isRailCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            {/* Mobile Close Button */}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="lg:hidden p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                aria-label="Close navigation sidebar"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

      {/* Quick Search Bar (when expanded) */}
      {!isRailCollapsed && (
        <div className="px-3 pt-3 pb-1">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter admin tools..."
              className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
            />
          </div>
        </div>
      )}

      {/* Accordion Navigation List */}
      <div
        ref={navScrollRef}
        onScroll={(e) => {
          savedScrollTopRef.current = e.currentTarget.scrollTop;
        }}
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
        className="flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none] px-2 py-3 space-y-3 custom-scrollbar"
      >
        {/* Super Admin Site-Wide Default Order Controls */}
        {canEditSiteWideOrder && !isRailCollapsed && (
          <div className="px-1 space-y-2">
            {!isReorderingNav ? (
              <button
                type="button"
                onClick={handleStartReordering}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-[11px] font-bold text-indigo-700 dark:text-amber-300 transition-colors cursor-pointer"
                title="Super Admin: Reorder or rename navigation sections, menu names & descriptions site-wide"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Edit Nav Order &amp; Names</span>
                </span>
                <span className="text-[9px] uppercase tracking-wider text-slate-400">Admin</span>
              </button>
            ) : (
              <div className="p-2.5 rounded-xl bg-indigo-50/80 dark:bg-amber-500/10 border border-indigo-200 dark:border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-indigo-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    Site-Wide Nav Editor
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelReordering}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md cursor-pointer"
                    aria-label="Cancel nav editing"
                    title="Cancel"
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
                    disabled={isSavingNavOrder}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingNavOrder ? 'Saving...' : 'Save Site-Wide'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetSiteWideOrder}
                    disabled={isSavingNavOrder}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                    title="Reset to system default order"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            )}

            {navOrderFeedback && (
              <div
                role="alert"
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-[11px] font-medium border ${
                  navOrderFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                }`}
              >
                {navOrderFeedback.type === 'success' ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="leading-tight">{navOrderFeedback.message}</span>
              </div>
            )}
          </div>
        )}

        {filteredGroups.map((group, groupIndex) => {
          const isOpen = isReorderingNav || openGroups[group.id] || searchQuery.length > 0;
          const hasActiveItem = group.items.some(item => item.id === activeTab);
          const isGroupDragOver = isReorderingNav && dragOverTarget === `group:${group.id}`;
          const isEditingThisGroup = editingFieldKey === `group:${group.id}`;

          return (
            <div
              key={group.id}
              draggable={isReorderingNav && !editingFieldKey}
              onDragStart={(e) => {
                if (!isReorderingNav || editingFieldKey) return;
                e.stopPropagation();
                setDragState({ kind: 'section', sectionKey: group.id });
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                if (!isReorderingNav || !dragState) return;
                e.preventDefault();
                setDragOverTarget(`group:${group.id}`);
              }}
              onDrop={(e) => {
                if (!isReorderingNav) return;
                e.preventDefault();
                e.stopPropagation();
                handleDropOnGroup(group.id);
              }}
              onDragEnd={() => {
                setDragState(null);
                setDragOverTarget(null);
              }}
              className={`space-y-1 rounded-xl transition-colors ${
                isGroupDragOver ? 'ring-1 ring-indigo-500 dark:ring-amber-400 bg-indigo-50/50 dark:bg-amber-500/5 p-1 -mx-1' : ''
              }`}
            >
              {/* Accordion Section Header */}
              {!isRailCollapsed ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => !isReorderingNav && toggleGroup(group.id)}
                      className={`flex-1 min-w-0 flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer ${
                        hasActiveItem
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isReorderingNav && (
                          <GripVertical className="w-3.5 h-3.5 text-indigo-500 dark:text-amber-400 shrink-0 cursor-grab" />
                        )}
                        <span className={`p-1 rounded-md border text-xs shrink-0 ${group.colorClass}`}>
                          {group.icon}
                        </span>
                        <span className="truncate">{group.title}</span>
                      </span>
                      {!isReorderingNav && (
                        isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                        )
                      )}
                    </button>

                    {isReorderingNav && (
                      <div className="flex items-center gap-0.5 shrink-0 pr-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFieldKey(isEditingThisGroup ? null : `group:${group.id}`)
                          }
                          className={`p-0.5 rounded transition cursor-pointer ${
                            isEditingThisGroup
                              ? 'bg-indigo-600 dark:bg-amber-500 text-white dark:text-slate-950'
                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                          title="Edit section name"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveGroup(groupIndex, 'up')}
                          disabled={groupIndex === 0}
                          className="p-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move group up"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveGroup(groupIndex, 'down')}
                          disabled={groupIndex === filteredGroups.length - 1}
                          className="p-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move group down"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isReorderingNav && isEditingThisGroup && (
                    <div className="px-2 pb-1 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={group.title}
                        maxLength={80}
                        onChange={(e) => handleUpdateGroupTitle(group.id, e.target.value)}
                        placeholder="Section title..."
                        className="flex-1 min-w-0 bg-white dark:bg-slate-950 border border-indigo-400 dark:border-amber-500/60 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setEditingFieldKey(null)}
                        className="px-2 py-1 rounded-lg bg-indigo-600 dark:bg-amber-500 text-white dark:text-slate-950 text-[10px] font-black cursor-pointer shrink-0"
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full text-center py-1">
                  <span className={`inline-flex p-2 rounded-xl border ${group.colorClass}`}>
                    {group.icon}
                  </span>
                </div>
              )}

              {/* Accordion Children Items */}
              {isOpen && (
                <div className={`space-y-0.5 ${!isRailCollapsed ? 'pl-2' : ''}`}>
                  {group.items.map((item, itemIndex) => {
                    const isActive = activeTab === item.id;
                    const isItemDragOver = isReorderingNav && dragOverTarget === `item:${item.id}`;
                    const isEditingThisItem = editingFieldKey === `item:${item.id}`;

                    return (
                      <div
                        key={item.id}
                        draggable={isReorderingNav && !editingFieldKey}
                        onDragStart={(e) => {
                          if (!isReorderingNav || editingFieldKey) return;
                          e.stopPropagation();
                          setDragState({ kind: 'item', sectionKey: group.id, itemId: item.id });
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          if (!isReorderingNav || !dragState || dragState.kind !== 'item') return;
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverTarget(`item:${item.id}`);
                        }}
                        onDrop={(e) => {
                          if (!isReorderingNav || !dragState || dragState.kind !== 'item') return;
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropOnItem(group.id, item.id);
                        }}
                        onDragEnd={() => {
                          setDragState(null);
                          setDragOverTarget(null);
                        }}
                        className={`space-y-1 rounded-xl transition-all ${
                          isItemDragOver ? 'ring-1 ring-indigo-500 dark:ring-amber-400 bg-indigo-50/70 dark:bg-amber-500/10' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (isReorderingNav) return;
                              if (navScrollRef.current) {
                                savedScrollTopRef.current = navScrollRef.current.scrollTop;
                              }
                              onTabChange(item.id);
                              if (onCloseMobile) onCloseMobile();
                            }}
                            title={isRailCollapsed ? item.label : undefined}
                            className={`flex-1 min-w-0 flex items-center justify-between p-2 rounded-xl text-xs font-semibold transition-all ${
                              isReorderingNav
                                ? 'bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 text-slate-700 dark:text-slate-200 cursor-grab active:cursor-grabbing'
                                : isActive
                                ? 'bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-500 cursor-pointer'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {isReorderingNav && !isRailCollapsed && (
                                <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <span className={`shrink-0 ${isActive && !isReorderingNav ? 'text-white' : ''}`}>
                                {item.icon}
                              </span>
                              {!isRailCollapsed && (
                                <div className="truncate text-left">
                                  <div className="truncate font-bold leading-tight">{item.label}</div>
                                  <div className={`text-[10px] truncate ${isActive && !isReorderingNav ? 'text-indigo-100' : 'text-slate-400 dark:text-slate-500'}`}>
                                    {item.shortDesc}
                                  </div>
                                </div>
                              )}
                            </div>

                            {!isRailCollapsed && !isReorderingNav && item.badge !== undefined && (
                              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${item.badgeColor || (isActive ? 'bg-white text-indigo-950 font-bold' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400')}`}>
                                {item.badge}
                              </span>
                            )}
                          </button>

                          {isReorderingNav && !isRailCollapsed && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingFieldKey(isEditingThisItem ? null : `item:${item.id}`)
                                }
                                className={`p-1 rounded transition cursor-pointer ${
                                  isEditingThisItem
                                    ? 'bg-indigo-600 dark:bg-amber-500 text-white dark:text-slate-950'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                                title="Edit menu name & description"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <div className="flex flex-col gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleMoveItem(group.id, itemIndex, 'up')}
                                  disabled={itemIndex === 0}
                                  className="p-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  title="Move item up"
                                >
                                  <ChevronUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveItem(group.id, itemIndex, 'down')}
                                  disabled={itemIndex === group.items.length - 1}
                                  className="p-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  title="Move item down"
                                >
                                  <ChevronDown className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {isReorderingNav && isEditingThisItem && !isRailCollapsed && (
                          <div className="p-2 rounded-xl bg-white dark:bg-slate-950 border border-indigo-300 dark:border-amber-500/40 space-y-1.5">
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-indigo-600 dark:text-amber-300 mb-0.5">
                                Menu Name
                              </label>
                              <input
                                type="text"
                                value={item.label}
                                maxLength={80}
                                onChange={(e) => handleUpdateItemText(item.id, { label: e.target.value })}
                                placeholder="Menu item name..."
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 dark:focus:border-amber-400 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                                autoFocus
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                                Description
                              </label>
                              <input
                                type="text"
                                value={item.shortDesc}
                                maxLength={200}
                                onChange={(e) => handleUpdateItemText(item.id, { description: e.target.value })}
                                placeholder="Short description..."
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 dark:focus:border-amber-400 rounded-lg px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none"
                              />
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => setEditingFieldKey(null)}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 dark:bg-amber-500 text-white dark:text-slate-950 text-[10px] font-black cursor-pointer"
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

      {/* Sidebar Footer Status Indicator */}
      {!isRailCollapsed && (
        <div className="p-3 m-2 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
            <span>Roster System</span>
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Live Sync
            </span>
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
            {locationsCount} Location Hubs Registered
          </div>
        </div>
      )}
      </aside>
    </>
  );
};
