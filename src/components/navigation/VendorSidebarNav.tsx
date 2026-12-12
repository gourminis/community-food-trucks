import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Inbox,
  Receipt,
  Percent,
  Calculator,
  Package,
  MessageSquare,
  Image as ImageIcon,
  Settings,
  Bug,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Menu,
  X,
  LogOut,
  Power,
  Store,
  ExternalLink,
  QrCode,
  Send,
  Star,
  CalendarDays,
  Calendar,
  Utensils,
  Sparkles,
  BarChart2,
  Share2,
  ShieldCheck,
  Users,
  Tag,
  Palette,
  Truck as TruckIcon,
  IdCard,
  ArrowUpDown,
  GripVertical,
  Save,
  RotateCcw,
  Check,
  AlertTriangle,
  Pencil,
  FileSpreadsheet
} from 'lucide-react';
import { Truck } from '../../types';
import { useAuth } from '../../firebase';
import {
  sidebarNavOrderService,
  SidebarNavOrderConfig,
  applySidebarNavOrder,
  extractSidebarNavOrder,
  setSectionLabelInConfig,
  setItemOverrideInConfig
} from '../../services/sidebarNavOrderService';

export type VendorTabKey =
  | 'trucks'
  | 'overview'
  | 'analytics'
  | 'profile'
  | 'menu'
  | 'special-offers'
  | 'media'
  | 'schedule'
  | 'monthly_calendar'
  | 'calendar'
  | 'catering'
  | 'rfps'
  | 'manual_leads'
  | 'packages'
  | 'sales_tax_lookup'
  | 'billing_vault'
  | 'invoices'
  | 'invoice_branding'
  | 'tax_overrides'
  | 'qr_studio'
  | 'label_studio'
  | 'sign_studio'
  | 'followers'
  | 'messaging'
  | 'messenger'
  | 'social'
  | 'review_sync'
  | 'compliance'
  | 'settings'
  | 'bug_reporter'
  | string;

export interface NavItemConfig {
  id: VendorTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
  badgeVariant?: 'red' | 'indigo' | 'amber' | 'emerald';
  description?: string;
}

export interface NavSectionConfig {
  sectionKey: string;
  title: string;
  items: NavItemConfig[];
}

export interface VendorProfileSummary {
  truckName: string;
  cuisine: string;
  avatarUrl?: string;
  isOnline: boolean;
  ownerEmail?: string;
}

export interface VendorSidebarNavProps {
  activeTab?: VendorTabKey;
  activeRoute?: string;
  onTabChange?: (tabId: VendorTabKey) => void;
  onRouteChange?: (routeId: string) => void;
  vendorProfile: VendorProfileSummary;
  trucks?: Truck[];
  selectedTruck?: Truck | null;
  onSelectTruck?: (truckId: string) => void;
  onToggleOnlineStatus: () => void;
  onLogout: () => void;
  badgeCounts?: {
    rfps?: number;
    messenger?: number;
    bugs?: number;
    compliance?: number;
  };
  onOpenPublicTruckPage?: () => void;
  isSuperAdmin?: boolean;
  isLocationAdmin?: boolean;
  isPro?: boolean;
}

export const VendorSidebarNav: React.FC<VendorSidebarNavProps> = ({
  activeTab: propActiveTab,
  activeRoute,
  onTabChange,
  onRouteChange,
  vendorProfile,
  trucks = [],
  selectedTruck,
  onSelectTruck,
  onToggleOnlineStatus,
  onLogout,
  badgeCounts = { rfps: 0, messenger: 0, bugs: 0 },
  onOpenPublicTruckPage,
  isSuperAdmin: propIsSuperAdmin
}) => {
  const { isSuperAdmin: authIsSuperAdmin, isRealSuperAdmin } = useAuth();
  const canEditSiteWideOrder = Boolean(propIsSuperAdmin || authIsSuperAdmin || isRealSuperAdmin);
  const currentActiveTab = activeRoute || propActiveTab || 'trucks';

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vendor_sidebar_collapsed');
      return saved === 'true';
    }
    return false;
  });

  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const navScrollRef = React.useRef<HTMLDivElement>(null);
  const savedScrollTopRef = React.useRef<number>(0);

  // Site-wide default nav order state (synced from Firestore navigation_config/vendor_sidebar_nav)
  const [savedSiteWideOrder, setSavedSiteWideOrder] = useState<SidebarNavOrderConfig | null>(() =>
    sidebarNavOrderService.getCachedOrder('vendor_sidebar_nav')
  );
  const [isReorderingNav, setIsReorderingNav] = useState<boolean>(false);
  const [draftOrderConfig, setDraftOrderConfig] = useState<SidebarNavOrderConfig | null>(null);
  const [isSavingNavOrder, setIsSavingNavOrder] = useState<boolean>(false);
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
      'vendor_sidebar_nav',
      (config) => {
        setSavedSiteWideOrder(config);
      },
      (err) => {
        console.warn('Vendor sidebar nav order sync warning:', err);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    localStorage.setItem('vendor_sidebar_collapsed', String(isCollapsed));
  }, [isCollapsed]);

  // Restore sidebar internal scroll position after tab change so links never jump
  useEffect(() => {
    if (navScrollRef.current) {
      navScrollRef.current.scrollTop = savedScrollTopRef.current;
    }
  }, [currentActiveTab]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isMobileOpen]);

  const navSections: NavSectionConfig[] = [
    {
      sectionKey: 'fleet_overview',
      title: 'Fleet & Overview',
      items: [
        {
          id: 'trucks',
          label: 'My Trucks',
          icon: LayoutDashboard,
          description: 'Fleet overview, register new truck & quick jump'
        },
        {
          id: 'analytics',
          label: 'Analytics & Trends',
          icon: BarChart2,
          description: 'Revenue velocity, popular items & sales analytics'
        }
      ]
    },
    {
      sectionKey: 'truck_profile_menu',
      title: 'Truck Profile & Menu',
      items: [
        {
          id: 'profile',
          label: 'Profile & Identity',
          icon: IdCard,
          description: 'Truck name, cuisine, contact links & Home Base origin'
        },
        {
          id: 'menu',
          label: 'Menu Catalog',
          icon: Utensils,
          description: 'Manage dishes, prices, availability & board menu photo'
        },
        {
          id: 'special-offers',
          label: 'Special Offers',
          icon: Sparkles,
          description: 'Promotional banner strip, daily specials & visibility toggle'
        },
        {
          id: 'media',
          label: 'Media & Logos',
          icon: ImageIcon,
          description: 'Brand logo & 16:9 exterior vehicle hero photo'
        },
        {
          id: 'schedule',
          label: 'Operating Stops',
          icon: Calendar,
          description: 'Scheduled parking routes, overlap alerts & stop history'
        }
      ]
    },
    {
      sectionKey: 'bookings_catering',
      title: 'Bookings & Catering',
      items: [
        {
          id: 'monthly_calendar',
          label: 'Monthly Calendar',
          icon: CalendarDays,
          description: 'Unified monthly commitment schedule for RFPs, leads & spots'
        },
        {
          id: 'calendar',
          label: 'Book Spots',
          icon: TruckIcon,
          description: 'Reserve open location shifts & dispatch briefings'
        },
        {
          id: 'catering',
          label: 'Catering RFPs & Bids',
          icon: Inbox,
          badgeCount: badgeCounts.rfps,
          badgeVariant: 'red',
          description: 'Incoming marketplace bidding opportunities and RFPs'
        },
        {
          id: 'manual_leads',
          label: 'Manual Bidding Portal',
          icon: Send,
          description: 'Off-platform lead intake, rapid quotes & manual bids'
        },
        {
          id: 'packages',
          label: 'Catering Menu Packages',
          icon: Package,
          description: 'Catering bundles, custom pricing, extras & fee presets'
        }
      ]
    },
    {
      sectionKey: 'financial_tools',
      title: 'Financial Tools',
      items: [
        {
          id: 'sales_tax_lookup',
          label: 'Sales Tax Rate Lookup',
          icon: Calculator,
          description: 'Instant WA DOR live rate & location code calculator'
        },
        {
          id: 'billing_vault',
          label: 'Invoices & Payments',
          icon: Receipt,
          description: 'Square POS, Stripe spot fees, custom PDF invoices & ERP sync'
        },
        {
          id: 'invoice_branding',
          label: 'Invoice Branding',
          icon: Palette,
          description: 'Customize invoice layout, logo header & accent theme'
        },
        {
          id: 'tax_overrides',
          label: 'Sales Tax Overrides',
          icon: Percent,
          description: 'WA DOR rate resolutions & destination configs'
        }
      ]
    },
    {
      sectionKey: 'marketing_crm',
      title: 'Marketing, CRM & Compliance',
      items: [
        {
          id: 'qr_studio',
          label: 'QR Code Studio',
          icon: QrCode,
          description: 'Custom printable window signs & physical scan analytics'
        },
        {
          id: 'label_studio',
          label: 'Kitchen Label Studio',
          icon: Tag,
          description: 'Printable kitchen ingredient & order labels'
        },
        {
          id: 'sign_studio',
          label: 'Custom Sign Studio',
          icon: FileSpreadsheet,
          description: '8.5×11, Legal & 11×17 menu boards and co-branded private event signs'
        },
        {
          id: 'followers',
          label: 'Followers & CRM',
          icon: Users,
          description: 'Subscribed foodie fans & drop broadcasts'
        },
        {
          id: 'messaging',
          label: 'Live Messenger',
          icon: MessageSquare,
          badgeCount: badgeCounts.messenger,
          badgeVariant: 'indigo',
          description: 'Direct thread communication with diners & hosts'
        },
        {
          id: 'social',
          label: 'Social Auto-Publisher',
          icon: Share2,
          description: 'Auto-generated drop post announcements'
        },
        {
          id: 'review_sync',
          label: 'Review Sync & Reputation',
          icon: Star,
          description: 'Google & Yelp review synchronization and score tracker'
        },
        {
          id: 'compliance',
          label: 'Compliance Vault',
          icon: ShieldCheck,
          description: 'Health permits, commissary proof & insurance documents'
        }
      ]
    },
    {
      sectionKey: 'security_support',
      title: 'Account & Support',
      items: [
        {
          id: 'settings',
          label: 'Account & Security',
          icon: Settings,
          description: 'Owner credentials, notifications & account controls'
        },
        {
          id: 'bug_reporter',
          label: 'System Bug Reporter',
          icon: Bug,
          badgeCount: badgeCounts.bugs,
          badgeVariant: 'amber',
          description: 'Submit runtime diagnostics & issue reports'
        }
      ]
    }
  ];

  const displayedSections = useMemo(
    () => applySidebarNavOrder(navSections, isReorderingNav ? draftOrderConfig : savedSiteWideOrder),
    [navSections, isReorderingNav, draftOrderConfig, savedSiteWideOrder]
  );

  const showNavFeedback = (type: 'success' | 'error', message: string) => {
    setNavOrderFeedback({ type, message });
    setTimeout(() => {
      setNavOrderFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const handleStartReordering = () => {
    const currentEffective = applySidebarNavOrder(navSections, savedSiteWideOrder);
    setDraftOrderConfig(extractSidebarNavOrder(currentEffective, savedSiteWideOrder));
    setEditingFieldKey(null);
    setNavOrderFeedback(null);
    setIsReorderingNav(true);
  };

  const handleCancelReordering = () => {
    setIsReorderingNav(false);
    setDraftOrderConfig(null);
    setEditingFieldKey(null);
    setDragState(null);
    setDragOverTarget(null);
  };

  const updateDraftFromSections = (nextSections: NavSectionConfig[]) => {
    setDraftOrderConfig((prev) => extractSidebarNavOrder(nextSections, prev || savedSiteWideOrder));
  };

  const handleUpdateSectionTitle = (sectionKey: string, title: string) => {
    setDraftOrderConfig((prev) => {
      const base = prev || extractSidebarNavOrder(displayedSections, savedSiteWideOrder);
      return setSectionLabelInConfig(base, sectionKey, title);
    });
  };

  const handleUpdateItemText = (itemId: string, patch: { label?: string; description?: string }) => {
    setDraftOrderConfig((prev) => {
      const base = prev || extractSidebarNavOrder(displayedSections, savedSiteWideOrder);
      return setItemOverrideInConfig(base, itemId, patch);
    });
  };

  const handleMoveSection = (sectionIndex: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? sectionIndex - 1 : sectionIndex + 1;
    if (targetIndex < 0 || targetIndex >= displayedSections.length) return;
    const next = [...displayedSections];
    const [moved] = next.splice(sectionIndex, 1);
    next.splice(targetIndex, 0, moved);
    updateDraftFromSections(next);
  };

  const handleMoveItem = (sectionKey: string, itemIndex: number, direction: 'up' | 'down') => {
    const next = displayedSections.map((section) => {
      if (section.sectionKey !== sectionKey) return section;
      const targetIndex = direction === 'up' ? itemIndex - 1 : itemIndex + 1;
      if (targetIndex < 0 || targetIndex >= section.items.length) return section;
      const nextItems = [...section.items];
      const [moved] = nextItems.splice(itemIndex, 1);
      nextItems.splice(targetIndex, 0, moved);
      return { ...section, items: nextItems };
    });
    updateDraftFromSections(next);
  };

  const handleDropOnSection = (targetSectionKey: string) => {
    if (!dragState) return;
    if (dragState.kind === 'section') {
      if (dragState.sectionKey === targetSectionKey) return;
      const fromIdx = displayedSections.findIndex((s) => s.sectionKey === dragState.sectionKey);
      const toIdx = displayedSections.findIndex((s) => s.sectionKey === targetSectionKey);
      if (fromIdx === -1 || toIdx === -1) return;
      const next = [...displayedSections];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      updateDraftFromSections(next);
    } else if (dragState.kind === 'item') {
      let movedItem: NavItemConfig | null = null;
      const withoutItem = displayedSections.map((s) => {
        if (s.sectionKey !== dragState.sectionKey) return s;
        const idx = s.items.findIndex((i) => i.id === dragState.itemId);
        if (idx !== -1) {
          movedItem = s.items[idx];
          return { ...s, items: s.items.filter((i) => i.id !== dragState.itemId) };
        }
        return s;
      });
      if (!movedItem) return;
      const next = withoutItem.map((s) =>
        s.sectionKey === targetSectionKey ? { ...s, items: [...s.items, movedItem!] } : s
      );
      updateDraftFromSections(next);
    }
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleDropOnItem = (targetSectionKey: string, targetItemId: string) => {
    if (!dragState || dragState.kind !== 'item') return;
    if (dragState.itemId === targetItemId) return;

    let movedItem: NavItemConfig | null = null;
    const withoutItem = displayedSections.map((s) => {
      if (s.sectionKey !== dragState.sectionKey) return s;
      const found = s.items.find((i) => i.id === dragState.itemId);
      if (found) {
        movedItem = found;
        return { ...s, items: s.items.filter((i) => i.id !== dragState.itemId) };
      }
      return s;
    });
    if (!movedItem) return;

    const next = withoutItem.map((s) => {
      if (s.sectionKey !== targetSectionKey) return s;
      const targetIdx = s.items.findIndex((i) => i.id === targetItemId);
      const nextItems = [...s.items];
      if (targetIdx === -1) {
        nextItems.push(movedItem!);
      } else {
        nextItems.splice(targetIdx, 0, movedItem!);
      }
      return { ...s, items: nextItems };
    });

    updateDraftFromSections(next);
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleSaveSiteWideOrder = async () => {
    const payload = draftOrderConfig || extractSidebarNavOrder(displayedSections, savedSiteWideOrder);
    setIsSavingNavOrder(true);
    setNavOrderFeedback(null);
    try {
      const saved = await sidebarNavOrderService.saveSiteWideOrder('vendor_sidebar_nav', payload);
      setSavedSiteWideOrder(saved);
      setIsReorderingNav(false);
      setDraftOrderConfig(null);
      setEditingFieldKey(null);
      showNavFeedback('success', 'Saved site-wide nav order, names & descriptions.');
    } catch (err: any) {
      console.error('Failed to save vendor sidebar site-wide order:', err);
      showNavFeedback('error', 'Failed to save site-wide nav settings. Check permissions and retry.');
    } finally {
      setIsSavingNavOrder(false);
    }
  };

  const handleResetSiteWideOrder = async () => {
    setIsSavingNavOrder(true);
    setNavOrderFeedback(null);
    try {
      await sidebarNavOrderService.resetSiteWideOrder('vendor_sidebar_nav');
      setSavedSiteWideOrder(null);
      setDraftOrderConfig(extractSidebarNavOrder(navSections));
      setEditingFieldKey(null);
      showNavFeedback('success', 'Reset site-wide nav order & labels to system default.');
    } catch (err: any) {
      console.error('Failed to reset vendor sidebar site-wide order:', err);
      showNavFeedback('error', 'Failed to reset site-wide nav settings. Please try again.');
    } finally {
      setIsSavingNavOrder(false);
    }
  };

  const isNavItemActive = (itemId: string) => {
    if (currentActiveTab === itemId) return true;
    if (itemId === 'trucks' && currentActiveTab === 'overview') return true;
    if (itemId === 'catering' && currentActiveTab === 'rfps') return true;
    if (itemId === 'messaging' && currentActiveTab === 'messenger') return true;
    if (itemId === 'followers' && (currentActiveTab === 'subscribers' || currentActiveTab === 'crm' || currentActiveTab === 'marketing')) return true;
    if (itemId === 'qr_studio' && (currentActiveTab === 'qr' || currentActiveTab === 'qr-sign')) return true;
    if (itemId === 'label_studio' && (currentActiveTab === 'labels' || currentActiveTab === 'kitchen-labels')) return true;
    if (itemId === 'review_sync' && currentActiveTab === 'reviews') return true;
    if (itemId === 'media' && currentActiveTab === 'media_vault') return true;
    if (itemId === 'billing_vault' && (currentActiveTab === 'invoices' || currentActiveTab === 'square' || currentActiveTab === 'stripe_billing')) return true;
    if (itemId === 'manual_leads' && (currentActiveTab === 'manual_bidding' || currentActiveTab === 'lead_intake')) return true;
    if (itemId === 'settings' && currentActiveTab === 'account') return true;
    return false;
  };

  const handleSelectTab = (id: string) => {
    if (isReorderingNav) return;
    if (navScrollRef.current) {
      savedScrollTopRef.current = navScrollRef.current.scrollTop;
    }
    if (onRouteChange) {
      onRouteChange(id);
    } else if (onTabChange) {
      onTabChange(id as any);
    }
    if (isMobileOpen) {
      setIsMobileOpen(false);
    }
  };

  const activeTruckName = selectedTruck?.name || vendorProfile.truckName || 'Vendor Portal';
  const activeTruckCuisine = selectedTruck?.cuisine || vendorProfile.cuisine || 'Food Truck';
  const activeTruckLogo = selectedTruck?.logo || vendorProfile.avatarUrl;

  return (
    <>
      {/* ========================================================================= */}
      {/* MOBILE TOP BAR (TRIGGER FOR DRAWER - STICKS BELOW GLOBAL TOP NAVBAR)      */}
      {/* ========================================================================= */}
      <div className="lg:hidden sticky top-14 sm:top-16 z-30 flex items-center justify-between gap-2 px-4 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className="p-2 -ml-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors cursor-pointer shrink-0"
            aria-label="Open navigation sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            {activeTruckLogo ? (
              <img
                src={activeTruckLogo}
                alt={activeTruckName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shadow-sm shrink-0">
                <Store className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-semibold text-sm leading-tight tracking-tight text-slate-900 dark:text-slate-100 truncate">
                {activeTruckName}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {activeTruckCuisine}
              </p>
            </div>
          </div>
        </div>

        {trucks.length > 1 && onSelectTruck && (
          <div className="relative shrink-0">
            <select
              value={selectedTruck?.id || trucks[0]?.id || ''}
              onChange={(e) => onSelectTruck(e.target.value)}
              aria-label="Switch active truck"
              className="appearance-none bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold rounded-lg pl-2.5 pr-7 py-1.5 max-w-[140px] truncate focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {trucks.map((t) => (
                <option key={t.id} value={t.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                  {t.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MOBILE DRAWER BACKDROP                                                    */}
      {/* ========================================================================= */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ========================================================================= */}
      {/* MAIN VERTICAL SIDEBAR CONTAINER (Matches Admin Control Panel Theme)       */}
      {/* ========================================================================= */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-[70] flex flex-col bg-white/95 dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 transition-[width,transform] duration-300 ease-in-out
          ${isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}
          ${isCollapsed ? 'lg:w-20' : 'lg:w-64'}
          w-72 max-w-[85vw] h-[100dvh] max-lg:pb-[env(safe-area-inset-bottom,0px)] lg:max-w-none lg:z-30 lg:shrink-0 lg:sticky lg:top-16 lg:bottom-auto lg:self-start lg:h-[calc(100vh-4rem)]
        `}
      >
        {/* ------------------------------------------------------------- */}
        {/* SIDEBAR HEADER & COLLAPSE TOGGLE                              */}
        {/* ------------------------------------------------------------- */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            {activeTruckLogo ? (
              <img
                src={activeTruckLogo}
                alt={activeTruckName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0 shadow-sm shadow-indigo-600/20">
                <Store className="w-5 h-5 text-white" />
              </div>
            )}

            {(!isCollapsed || isMobileOpen) && (
              <div className="flex flex-col min-w-0 transition-opacity duration-200">
                <span className="font-bold text-sm text-slate-900 dark:text-slate-100 tracking-tight truncate">
                  Vendor Hub
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                  {trucks.length > 0 ? `${trucks.length} ${trucks.length === 1 ? 'Truck' : 'Trucks'} · Unified` : 'Fleet Portal'}
                </span>
              </div>
            )}
          </div>

          {/* Desktop Toggle Button */}
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors cursor-pointer"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg focus:outline-none cursor-pointer"
            aria-label="Close navigation sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* GLOBAL TRUCK SELECTOR (SIDEBAR TOP)                           */}
        {/* ------------------------------------------------------------- */}
        {trucks.length > 0 && (!isCollapsed || isMobileOpen) && (
          <div className="px-3 pt-3 pb-2.5 border-b border-slate-100 dark:border-slate-800/80 shrink-0 space-y-2">
            <label
              htmlFor="sidebar-global-truck-selector"
              className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1"
            >
              Active Truck
            </label>
            <div className="relative">
              <select
                id="sidebar-global-truck-selector"
                value={selectedTruck?.id || trucks[0]?.id || ''}
                onChange={(e) => onSelectTruck?.(e.target.value)}
                className="w-full appearance-none bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors cursor-pointer truncate"
              >
                {trucks.map((t) => (
                  <option key={t.id} value={t.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                    {t.name}{t.cuisine ? ` · ${t.cuisine}` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {onOpenPublicTruckPage && (
              <button
                type="button"
                onClick={onOpenPublicTruckPage}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 border border-indigo-200/80 dark:border-indigo-500/25 rounded-xl transition-colors group cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <Store className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">View Public Storefront</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 shrink-0" />
              </button>
            )}
          </div>
        )}

        {/* Fallback storefront link if no trucks loaded yet */}
        {trucks.length === 0 && onOpenPublicTruckPage && (!isCollapsed || isMobileOpen) && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <button
              type="button"
              onClick={onOpenPublicTruckPage}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 border border-indigo-200/80 dark:border-indigo-500/25 rounded-xl transition-colors group cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">View Public Storefront</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 shrink-0" />
            </button>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* SCROLLABLE NAVIGATION TREE                                    */}
        {/* ------------------------------------------------------------- */}
        <div
          ref={navScrollRef}
          onScroll={(e) => {
            savedScrollTopRef.current = e.currentTarget.scrollTop;
          }}
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
          className="flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none] px-3 py-4 space-y-5 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent"
        >
          {/* Super Admin Site-Wide Default Order Controls */}
          {canEditSiteWideOrder && (!isCollapsed || isMobileOpen) && (
            <div className="space-y-2">
              {!isReorderingNav ? (
                <button
                  type="button"
                  onClick={handleStartReordering}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/70 text-[11px] font-semibold text-slate-700 dark:text-amber-300 transition-colors cursor-pointer"
                  title="Super Admin: Reorder or rename navigation sections, menu names & descriptions site-wide"
                >
                  <span className="flex items-center gap-2 truncate">
                    <ArrowUpDown className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-amber-400" />
                    <span className="truncate">Edit Nav Order &amp; Names</span>
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-slate-400">Admin</span>
                </button>
              ) : (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                      <ArrowUpDown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      Site-Wide Nav Editor
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelReordering}
                      className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-md hover:bg-amber-100 dark:hover:bg-slate-800/80 cursor-pointer"
                      aria-label="Cancel nav editing"
                      title="Cancel"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-snug">
                    Drag or use arrows to reorder, click the pencil icon to rename or edit descriptions, then save site-wide.
                  </p>
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={handleSaveSiteWideOrder}
                      disabled={isSavingNavOrder}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingNavOrder ? 'Saving...' : 'Save Site-Wide'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetSiteWideOrder}
                      disabled={isSavingNavOrder}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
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

          {displayedSections.map((section, sectionIndex) => {
            const isSectionDragOver = isReorderingNav && dragOverTarget === `section:${section.sectionKey}`;
            const isEditingThisSection = editingFieldKey === `section:${section.sectionKey}`;

            return (
              <div
                key={section.sectionKey}
                draggable={isReorderingNav && !editingFieldKey}
                onDragStart={(e) => {
                  if (!isReorderingNav || editingFieldKey) return;
                  e.stopPropagation();
                  setDragState({ kind: 'section', sectionKey: section.sectionKey });
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!isReorderingNav || !dragState) return;
                  e.preventDefault();
                  setDragOverTarget(`section:${section.sectionKey}`);
                }}
                onDrop={(e) => {
                  if (!isReorderingNav) return;
                  e.preventDefault();
                  e.stopPropagation();
                  handleDropOnSection(section.sectionKey);
                }}
                onDragEnd={() => {
                  setDragState(null);
                  setDragOverTarget(null);
                }}
                className={`space-y-1 rounded-xl transition-colors ${
                  isSectionDragOver ? 'ring-1 ring-amber-400/70 bg-amber-500/5 p-1 -mx-1' : ''
                }`}
              >
                {/* Category Sub-Header */}
                {(!isCollapsed || isMobileOpen) ? (
                  <div className="space-y-1.5">
                    <div className="px-2.5 pb-1 flex items-center justify-between gap-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider select-none">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isReorderingNav && (
                          <GripVertical className="w-3.5 h-3.5 text-amber-500 shrink-0 cursor-grab active:cursor-grabbing" />
                        )}
                        <span className="truncate">{section.title}</span>
                      </div>

                      {isReorderingNav && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingFieldKey(isEditingThisSection ? null : `section:${section.sectionKey}`)
                            }
                            className={`p-0.5 rounded transition cursor-pointer ${
                              isEditingThisSection
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300'
                            }`}
                            title="Edit section name"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSection(sectionIndex, 'up')}
                            disabled={sectionIndex === 0}
                            className="p-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            title="Move section up"
                            aria-label={`Move ${section.title} section up`}
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSection(sectionIndex, 'down')}
                            disabled={sectionIndex === displayedSections.length - 1}
                            className="p-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            title="Move section down"
                            aria-label={`Move ${section.title} section down`}
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isReorderingNav && isEditingThisSection && (
                      <div className="px-2 pb-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={section.title}
                          maxLength={80}
                          onChange={(e) => handleUpdateSectionTitle(section.sectionKey, e.target.value)}
                          placeholder="Section name..."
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
                  <div className="h-px bg-slate-200 dark:bg-slate-800/80 mx-2 my-2" />
                )}

                {/* Navigation Items */}
                <div className="space-y-1">
                  {section.items.map((item, itemIndex) => {
                    const Icon = item.icon;
                    const isActive = isNavItemActive(item.id);
                    const isItemDragOver = isReorderingNav && dragOverTarget === `item:${item.id}`;
                    const isEditingThisItem = editingFieldKey === `item:${item.id}`;

                    return (
                      <div
                        key={item.id}
                        draggable={isReorderingNav && !editingFieldKey}
                        onDragStart={(e) => {
                          if (!isReorderingNav || editingFieldKey) return;
                          e.stopPropagation();
                          setDragState({ kind: 'item', sectionKey: section.sectionKey, itemId: item.id });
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
                          handleDropOnItem(section.sectionKey, item.id);
                        }}
                        onDragEnd={() => {
                          setDragState(null);
                          setDragOverTarget(null);
                        }}
                        className={`relative rounded-xl transition-all space-y-1 ${
                          isItemDragOver ? 'ring-1 ring-amber-400 bg-amber-500/10' : ''
                        }`}
                        onMouseEnter={() => setHoveredItemId(item.id)}
                        onMouseLeave={() => setHoveredItemId(null)}
                      >
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleSelectTab(item.id)}
                            title={item.description ? `${item.label} — ${item.description}` : item.label}
                            className={`flex-1 min-w-0 flex items-center transition rounded-xl group relative
                              ${isReorderingNav ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}
                              ${isCollapsed && !isMobileOpen ? 'justify-center p-2.5' : 'justify-between px-2.5 py-2 min-h-[42px]'}
                              ${
                                isActive && !isReorderingNav
                                  ? 'bg-indigo-600 text-white font-bold shadow-sm shadow-indigo-600/20'
                                  : isReorderingNav
                                    ? 'bg-white dark:bg-slate-900/90 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/40'
                                    : 'hover:bg-slate-100/90 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/70'
                              }
                            `}
                            aria-current={isActive ? 'page' : undefined}
                          >
                            <div className={`flex items-center min-w-0 ${isCollapsed && !isMobileOpen ? 'justify-center' : 'space-x-2.5 truncate'}`}>
                              {/* Drag grip in reorder mode */}
                              {isReorderingNav && (!isCollapsed || isMobileOpen) && (
                                <GripVertical className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                              )}

                              {/* Icon Box matching Admin Sidebar */}
                              <div
                                className={`p-1.5 rounded-lg shrink-0 transition-transform group-hover:scale-105 ${
                                  isActive && !isReorderingNav
                                    ? 'bg-white/15 text-white'
                                    : 'bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>

                              {/* Label & Description */}
                              {(!isCollapsed || isMobileOpen) && (
                                <div className="min-w-0 flex-1 text-left">
                                  <span className="text-xs block truncate leading-tight font-bold">{item.label}</span>
                                  {item.description && (
                                    <span
                                      className={`block truncate text-[10px] font-normal leading-tight mt-0.5 ${
                                        isActive && !isReorderingNav
                                          ? 'text-indigo-100'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {item.description}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Inline Numeric Counter Pill */}
                            {!isReorderingNav && item.badgeCount && item.badgeCount > 0 ? (
                              <span
                                className={`shrink-0 text-[10px] px-1.5 py-0.5 font-mono font-bold rounded-md
                                  ${
                                    isActive
                                      ? 'bg-white/20 text-white'
                                      : item.badgeVariant === 'red'
                                      ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                      : item.badgeVariant === 'indigo'
                                      ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                      : item.badgeVariant === 'emerald'
                                      ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  }
                                  ${
                                    isCollapsed && !isMobileOpen
                                      ? 'absolute -top-1 -right-1 px-1.5 py-0.2 text-[10px]'
                                      : ''
                                  }
                                `}
                              >
                                {item.badgeCount}
                              </span>
                            ) : null}
                          </button>

                          {/* Edit Pencil + Up / Down Item Reorder Arrows */}
                          {isReorderingNav && (!isCollapsed || isMobileOpen) && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingFieldKey(isEditingThisItem ? null : `item:${item.id}`)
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
                                  onClick={() => handleMoveItem(section.sectionKey, itemIndex, 'up')}
                                  disabled={itemIndex === 0}
                                  className="p-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  title="Move item up"
                                  aria-label={`Move ${item.label} up`}
                                >
                                  <ChevronUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveItem(section.sectionKey, itemIndex, 'down')}
                                  disabled={itemIndex === section.items.length - 1}
                                  className="p-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  title="Move item down"
                                  aria-label={`Move ${item.label} down`}
                                >
                                  <ChevronDown className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {isReorderingNav && isEditingThisItem && (!isCollapsed || isMobileOpen) && (
                          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-amber-300 dark:border-amber-500/40 space-y-1.5">
                            <div>
                              <label className="block text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-0.5">
                                Menu Name
                              </label>
                              <input
                                type="text"
                                value={item.label}
                                maxLength={80}
                                onChange={(e) => handleUpdateItemText(item.id, { label: e.target.value })}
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
                                value={item.description || ''}
                                maxLength={200}
                                onChange={(e) => handleUpdateItemText(item.id, { description: e.target.value })}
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

                        {/* Tooltip for Compact State on Desktop */}
                        {isCollapsed && !isMobileOpen && hoveredItemId === item.id && (
                          <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 pointer-events-none">
                            <div className="bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xl border border-slate-700 whitespace-nowrap flex items-center gap-2">
                              <span>{item.label}</span>
                              {item.badgeCount && item.badgeCount > 0 && (
                                <span className="bg-indigo-600 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                                  {item.badgeCount}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* STICKY PROFILE FOOTER & STATUS (MATCHING ADMIN SIDEBAR)       */}
        {/* ------------------------------------------------------------- */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-950/60 shrink-0 space-y-2">
          {/* Profile Card & Logout Trigger */}
          <div
            className={`flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 transition-colors ${
              isCollapsed && !isMobileOpen ? 'flex-col gap-2 p-1.5' : ''
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {vendorProfile.avatarUrl ? (
                <img
                  src={vendorProfile.avatarUrl}
                  alt={vendorProfile.truckName}
                  className="w-8 h-8 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center font-bold text-xs shrink-0">
                  {vendorProfile.truckName?.charAt(0) || 'V'}
                </div>
              )}

              {(!isCollapsed || isMobileOpen) && (
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-200 truncate">
                    {vendorProfile.truckName || 'Food Truck Owner'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {vendorProfile.ownerEmail || 'vendor@communityfoodtrucks.com'}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors focus:outline-none focus:ring-1 focus:ring-rose-500 cursor-pointer"
              title="Sign out of Vendor Portal"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {(!isCollapsed || isMobileOpen) && (
            <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="font-medium">Vendor Hub Active</span>
              </span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">Online</span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
