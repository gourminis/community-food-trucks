import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Save,
  RotateCcw,
  Check,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  GripVertical,
  AlertTriangle,
  Truck,
  MapPin,
  ShieldCheck,
  Pencil
} from 'lucide-react';
import {
  sidebarNavOrderService,
  SidebarNavConfigKey,
  SidebarNavOrderConfig,
  applySidebarNavOrder,
  extractSidebarNavOrder,
  setSectionLabelInConfig,
  setItemOverrideInConfig
} from '../../services/sidebarNavOrderService';

interface ModalNavItem {
  id: string;
  label: string;
  description: string;
}

interface ModalNavSection {
  sectionKey: string;
  title: string;
  items: ModalNavItem[];
}

const DEFAULT_ADMIN_SECTIONS: ModalNavSection[] = [
  {
    sectionKey: 'dashboard',
    title: 'Dashboard',
    items: [
      { id: 'dashboard', label: 'Platform Dashboard', description: 'iOS App Grid Launchpad' },
      { id: 'foodie-portal', label: 'Foodie Portal Manager', description: 'Toggle Beta Features & Tabs' },
      { id: 'mobile-builder', label: 'Mobile Site Builder (/m)', description: 'Drag & Drop Phone Physics' },
      { id: 'activity-stream', label: 'Recent Activity Stream', description: 'Chronological Audit Logs' },
      { id: 'analytics', label: 'SEO & Search Terms', description: 'Keywords & Impressions' },
      { id: 'visitor-log', label: 'Visitor Telemetry', description: 'Live Visitor & Maps Events' },
      { id: 'bugs', label: 'Bug Telemetry', description: 'Exception Error Audits' }
    ]
  },
  {
    sectionKey: 'trucks',
    title: 'Trucks',
    items: [
      { id: 'trucks', label: 'Food Trucks Directory', description: 'Fleet CRUD & Approvals' },
      { id: 'classifieds', label: 'Classifieds Marketplace', description: 'Trucks & Equipment For Sale' },
      { id: 'trading-cards', label: 'Trading Card Studio', description: '3D Collector Cards & Rules' },
      { id: 'ghost-studio', label: 'Ghost Trucks & Hubs', description: 'Unclaimed Listings, Import & Archive' },
      { id: 'qr-studio', label: 'Window QR Sign Studio', description: 'Window Posters & Links' },
      { id: 'location-managers', label: 'Host Managers', description: 'Property Host Directory' },
      { id: 'crm-marketing', label: 'Master CRM', description: 'Audience & Campaign Rules' }
    ]
  },
  {
    sectionKey: 'locations',
    title: 'Locations',
    items: [
      { id: 'locations', label: 'Authorized Hubs', description: 'City Hubs & Zone Maps' },
      { id: 'tax-diagnostic', label: 'WA DOR Tax Sync', description: 'Department of Revenue Sync' }
    ]
  },
  {
    sectionKey: 'financials',
    title: 'Financials',
    items: [
      { id: 'ledger', label: 'Financial Ledger', description: 'Payouts & Stripe Vault' },
      { id: 'integrations', label: 'Square & Tax APIs', description: 'POS Tokens & Tax Sync' }
    ]
  },
  {
    sectionKey: 'messaging',
    title: 'Messaging',
    items: [
      { id: 'catering', label: 'Catering Dispatch', description: 'RFP Proposals & Vendor Bids' },
      { id: 'messaging-gateway', label: 'Email & SMS Gateway', description: 'Nodemailer & Twilio Proxy' }
    ]
  },
  {
    sectionKey: 'system',
    title: 'System & CMS',
    items: [
      { id: 'users', label: 'User RBAC Matrix', description: 'Permissions & Accounts' },
      { id: 'login-history', label: 'Auth History Audit', description: 'Timestamps & IPs' },
      { id: 'overrides', label: 'Master Overrides', description: 'Emergency Locks' },
      { id: 'system', label: 'System Settings', description: 'Global Config Flags' },
      { id: 'cms-studio', label: 'Site Copy CMS', description: 'Inline Page Text' },
      { id: 'seo-cms', label: 'SEO CMS Studio', description: 'Meta Tags & OpenGraph' }
    ]
  }
];

const DEFAULT_VENDOR_SECTIONS: ModalNavSection[] = [
  {
    sectionKey: 'fleet_overview',
    title: 'Fleet & Overview',
    items: [
      { id: 'trucks', label: 'My Trucks', description: 'Fleet overview, register new truck & quick jump' },
      { id: 'analytics', label: 'Analytics & Trends', description: 'Revenue velocity, popular items & sales analytics' }
    ]
  },
  {
    sectionKey: 'truck_profile_menu',
    title: 'Truck Profile & Menu',
    items: [
      { id: 'profile', label: 'Profile & Identity', description: 'Truck name, cuisine, contact links & Home Base origin' },
      { id: 'menu', label: 'Menu Catalog', description: 'Manage dishes, prices, availability & board menu photo' },
      { id: 'special-offers', label: 'Special Offers', description: 'Promotional banner strip, daily specials & visibility toggle' },
      { id: 'media', label: 'Media & Logos', description: 'Brand logo & 16:9 exterior vehicle hero photo' },
      { id: 'schedule', label: 'Operating Stops', description: 'Scheduled parking routes, overlap alerts & stop history' }
    ]
  },
  {
    sectionKey: 'bookings_catering',
    title: 'Bookings & Catering',
    items: [
      { id: 'monthly_calendar', label: 'Monthly Calendar', description: 'Unified monthly commitment schedule for RFPs, leads & spots' },
      { id: 'calendar', label: 'Book Spots', description: 'Reserve open location shifts & dispatch briefings' },
      { id: 'catering', label: 'Catering RFPs & Bids', description: 'Incoming marketplace bidding opportunities and RFPs' },
      { id: 'manual_leads', label: 'Manual Bidding Portal', description: 'Off-platform lead intake, rapid quotes & manual bids' },
      { id: 'packages', label: 'Catering Menu Packages', description: 'Catering bundles, custom pricing, extras & fee presets' }
    ]
  },
  {
    sectionKey: 'financial_tools',
    title: 'Financial Tools',
    items: [
      { id: 'sales_tax_lookup', label: 'Sales Tax Rate Lookup', description: 'Instant WA DOR live rate & location code calculator' },
      { id: 'billing_vault', label: 'Invoices & Payments', description: 'Square POS, Stripe spot fees, custom PDF invoices & ERP sync' },
      { id: 'invoice_branding', label: 'Invoice Branding', description: 'Customize invoice layout, logo header & accent theme' },
      { id: 'tax_overrides', label: 'Sales Tax Overrides', description: 'WA DOR rate resolutions & destination configs' }
    ]
  },
  {
    sectionKey: 'marketing_crm',
    title: 'Marketing, CRM & Compliance',
    items: [
      { id: 'qr_studio', label: 'QR Code Studio', description: 'Custom printable window signs & physical scan analytics' },
      { id: 'label_studio', label: 'Kitchen Label Studio', description: 'Printable kitchen ingredient & order labels' },
      { id: 'followers', label: 'Followers & CRM', description: 'Subscribed foodie fans & drop broadcasts' },
      { id: 'messaging', label: 'Live Messenger', description: 'Direct thread communication with diners & hosts' },
      { id: 'social', label: 'Social Auto-Publisher', description: 'Auto-generated drop post announcements' },
      { id: 'review_sync', label: 'Review Sync & Reputation', description: 'Google & Yelp review synchronization and score tracker' },
      { id: 'compliance', label: 'Compliance Vault', description: 'Health permits, commissary proof & insurance documents' }
    ]
  },
  {
    sectionKey: 'security_support',
    title: 'Account & Support',
    items: [
      { id: 'settings', label: 'Account & Security', description: 'Owner credentials, notifications & account controls' },
      { id: 'bug_reporter', label: 'System Bug Reporter', description: 'Submit runtime diagnostics & issue reports' }
    ]
  }
];

const DEFAULT_LOCATION_ADMIN_SECTIONS: ModalNavSection[] = [
  {
    sectionKey: 'shifts',
    title: 'Shifts & Inquiries',
    items: [
      { id: 'inbox', label: 'Requests Inbox', description: 'Approve & manage shift requests' },
      { id: 'blocks', label: 'Weekly Shift Calendar', description: 'Master spot roster & schedule' }
    ]
  },
  {
    sectionKey: 'spots',
    title: 'Spots & Locations',
    items: [
      { id: 'hubs', label: 'Locations & Stalls Console', description: 'Directory, satellite stalls & gates' },
      { id: 'perks', label: 'Sponsored Perks', description: 'Coupons & employee discounts' },
      { id: 'spot_fees', label: 'Spot Fee Management', description: 'Daily pricing & spot tiers' }
    ]
  },
  {
    sectionKey: 'compliance',
    title: 'Compliance & Rules',
    items: [
      { id: 'compliance', label: 'Site Standards & Permits', description: 'Ordinances & inspection logs' },
      { id: 'tax_lookup', label: 'WA Sales Tax Lookup', description: 'City & county DOR rate tool' }
    ]
  },
  {
    sectionKey: 'financials',
    title: 'Financials & Ledger',
    items: [
      { id: 'ledger', label: 'Financial Ledger', description: 'Payouts, fees & transactions' },
      { id: 'billing', label: 'Driver Billing Portal', description: 'Cards, subscriptions & billing' }
    ]
  }
];

export interface SidebarNavOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPortal?: SidebarNavConfigKey;
}

export function SidebarNavOrderModal({
  isOpen,
  onClose,
  initialPortal = 'admin_sidebar_nav'
}: SidebarNavOrderModalProps) {
  const [selectedPortal, setSelectedPortal] = useState<SidebarNavConfigKey>(initialPortal);
  const [draftConfig, setDraftConfig] = useState<SidebarNavOrderConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [dragState, setDragState] = useState<
    | { kind: 'section'; sectionKey: string }
    | { kind: 'item'; sectionKey: string; itemId: string }
    | null
  >(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null);

  const canonicalDefaults = useMemo(
    () =>
      selectedPortal === 'admin_sidebar_nav'
        ? DEFAULT_ADMIN_SECTIONS
        : selectedPortal === 'vendor_sidebar_nav'
          ? DEFAULT_VENDOR_SECTIONS
          : DEFAULT_LOCATION_ADMIN_SECTIONS,
    [selectedPortal]
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    setFeedback(null);
    setEditingFieldKey(null);

    sidebarNavOrderService
      .getSiteWideOrder(selectedPortal)
      .then((saved) => {
        if (!cancelled) {
          setDraftConfig(saved);
        }
      })
      .catch((err) => {
        console.error('Failed to load site-wide sidebar order:', err);
        if (!cancelled) {
          setFeedback({ type: 'error', message: 'Could not load saved order from Firestore.' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedPortal]);

  const displayedSections = useMemo(
    () => applySidebarNavOrder(canonicalDefaults, draftConfig),
    [canonicalDefaults, draftConfig]
  );

  if (!isOpen) return null;

  const updateSections = (nextSections: ModalNavSection[]) => {
    setDraftConfig((prev) => extractSidebarNavOrder(nextSections, prev));
    setFeedback(null);
  };

  const handleUpdateSectionTitle = (sectionKey: string, title: string) => {
    setDraftConfig((prev) => {
      const base = prev || extractSidebarNavOrder(displayedSections);
      return setSectionLabelInConfig(base, sectionKey, title);
    });
    setFeedback(null);
  };

  const handleUpdateItemText = (itemId: string, patch: { label?: string; description?: string }) => {
    setDraftConfig((prev) => {
      const base = prev || extractSidebarNavOrder(displayedSections);
      return setItemOverrideInConfig(base, itemId, patch);
    });
    setFeedback(null);
  };

  const moveSection = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= displayedSections.length) return;
    const next = [...displayedSections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateSections(next);
  };

  const moveItem = (sectionKey: string, itemIndex: number, direction: 'up' | 'down') => {
    const next = displayedSections.map((sec) => {
      if (sec.sectionKey !== sectionKey) return sec;
      const target = direction === 'up' ? itemIndex - 1 : itemIndex + 1;
      if (target < 0 || target >= sec.items.length) return sec;
      const nextItems = [...sec.items];
      const [moved] = nextItems.splice(itemIndex, 1);
      nextItems.splice(target, 0, moved);
      return { ...sec, items: nextItems };
    });
    updateSections(next);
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
      updateSections(next);
    } else if (dragState.kind === 'item') {
      let movedItem: ModalNavItem | null = null;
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
      const next = withoutItem.map((s) =>
        s.sectionKey === targetSectionKey ? { ...s, items: [...s.items, movedItem!] } : s
      );
      updateSections(next);
    }
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleDropOnItem = (targetSectionKey: string, targetItemId: string) => {
    if (!dragState || dragState.kind !== 'item' || dragState.itemId === targetItemId) return;

    let movedItem: ModalNavItem | null = null;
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
    updateSections(next);
    setDragState(null);
    setDragOverTarget(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const configToSave = extractSidebarNavOrder(displayedSections, draftConfig);
      const saved = await sidebarNavOrderService.saveSiteWideOrder(selectedPortal, configToSave);
      setDraftConfig(saved);
      setEditingFieldKey(null);
      setFeedback({
        type: 'success',
        message: 'Saved site-wide nav order, names & descriptions. All portals now sync live.'
      });
    } catch (err) {
      console.error('Failed to save site-wide sidebar order:', err);
      setFeedback({
        type: 'error',
        message: 'Failed to save site-wide nav settings to Firestore. Please try again.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await sidebarNavOrderService.resetSiteWideOrder(selectedPortal);
      setDraftConfig(null);
      setEditingFieldKey(null);
      setFeedback({
        type: 'success',
        message: 'Restored system default nav order, names & descriptions site-wide.'
      });
    } catch (err) {
      console.error('Failed to reset site-wide sidebar order:', err);
      setFeedback({
        type: 'error',
        message: 'Failed to reset site-wide nav settings. Please try again.'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full p-6 space-y-5 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ArrowUpDown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white leading-tight flex items-center gap-2">
                <span>Site-Wide Sidebar Nav Editor</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  Super Admin
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Reorder sections &amp; items and customize menu names and descriptions saved site-wide.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Portal Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedPortal('admin_sidebar_nav')}
            className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              selectedPortal === 'admin_sidebar_nav'
                ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Master Admin</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedPortal('vendor_sidebar_nav')}
            className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              selectedPortal === 'vendor_sidebar_nav'
                ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Vendor Hub</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedPortal('location_admin_sidebar_nav')}
            className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              selectedPortal === 'location_admin_sidebar_nav'
                ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>Location Admin</span>
          </button>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            role="alert"
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border shrink-0 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
            }`}
          >
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Scrollable Reorder List */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Loading current site-wide order...
            </div>
          ) : (
            displayedSections.map((section, sectionIndex) => {
              const isSectionDragOver = dragOverTarget === `section:${section.sectionKey}`;
              const isEditingThisSection = editingFieldKey === `section:${section.sectionKey}`;

              return (
                <div
                  key={section.sectionKey}
                  draggable={!editingFieldKey}
                  onDragStart={(e) => {
                    if (editingFieldKey) return;
                    e.stopPropagation();
                    setDragState({ kind: 'section', sectionKey: section.sectionKey });
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (!dragState) return;
                    e.preventDefault();
                    setDragOverTarget(`section:${section.sectionKey}`);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropOnSection(section.sectionKey);
                  }}
                  onDragEnd={() => {
                    setDragState(null);
                    setDragOverTarget(null);
                  }}
                  className={`p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border transition-all space-y-2.5 ${
                    isSectionDragOver
                      ? 'border-amber-500 ring-2 ring-amber-500/20'
                      : 'border-slate-200/90 dark:border-slate-700/80'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                        <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 truncate">
                          {section.title}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          ({section.items.length})
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingFieldKey(isEditingThisSection ? null : `section:${section.sectionKey}`)
                          }
                          className={`p-1 rounded-lg border transition cursor-pointer ${
                            isEditingThisSection
                              ? 'bg-amber-500 border-amber-500 text-slate-950'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600'
                          }`}
                          title="Edit section name"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(sectionIndex, 'up')}
                          disabled={sectionIndex === 0}
                          className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move section up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(sectionIndex, 'down')}
                          disabled={sectionIndex === displayedSections.length - 1}
                          className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move section down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditingThisSection && (
                      <div className="flex items-center gap-2 pl-6">
                        <input
                          type="text"
                          value={section.title}
                          maxLength={80}
                          onChange={(e) => handleUpdateSectionTitle(section.sectionKey, e.target.value)}
                          placeholder="Section name..."
                          className="flex-1 bg-white dark:bg-slate-900 border border-amber-500/60 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => setEditingFieldKey(null)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer shrink-0"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 pl-1">
                    {section.items.map((item, itemIndex) => {
                      const isItemDragOver = dragOverTarget === `item:${item.id}`;
                      const isEditingThisItem = editingFieldKey === `item:${item.id}`;
                      return (
                        <div
                          key={item.id}
                          draggable={!editingFieldKey}
                          onDragStart={(e) => {
                            if (editingFieldKey) return;
                            e.stopPropagation();
                            setDragState({ kind: 'item', sectionKey: section.sectionKey, itemId: item.id });
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => {
                            if (!dragState || dragState.kind !== 'item') return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDragOverTarget(`item:${item.id}`);
                          }}
                          onDrop={(e) => {
                            if (!dragState || dragState.kind !== 'item') return;
                            e.preventDefault();
                            e.stopPropagation();
                            handleDropOnItem(section.sectionKey, item.id);
                          }}
                          onDragEnd={() => {
                            setDragState(null);
                            setDragOverTarget(null);
                          }}
                          className={`px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border transition-all space-y-2 ${
                            editingFieldKey ? '' : 'cursor-grab active:cursor-grabbing'
                          } ${
                            isItemDragOver
                              ? 'border-amber-500 ring-1 ring-amber-500/40'
                              : isEditingThisItem
                                ? 'border-amber-500/60'
                                : 'border-slate-200/80 dark:border-slate-700/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 flex items-center justify-center shrink-0">
                                {itemIndex + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {item.label}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {item.description}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingFieldKey(isEditingThisItem ? null : `item:${item.id}`)
                                }
                                className={`p-1 rounded-lg transition cursor-pointer ${
                                  isEditingThisItem
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-amber-600'
                                }`}
                                title="Edit menu name & description"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveItem(section.sectionKey, itemIndex, 'up')}
                                disabled={itemIndex === 0}
                                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                title="Move item up"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveItem(section.sectionKey, itemIndex, 'down')}
                                disabled={itemIndex === section.items.length - 1}
                                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                title="Move item down"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditingThisItem && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                  Menu Name
                                </label>
                                <input
                                  type="text"
                                  value={item.label}
                                  maxLength={80}
                                  onChange={(e) => handleUpdateItemText(item.id, { label: e.target.value })}
                                  placeholder="Menu item name..."
                                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-amber-500 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                                  autoFocus
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                  Description
                                </label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={item.description}
                                    maxLength={200}
                                    onChange={(e) => handleUpdateItemText(item.id, { description: e.target.value })}
                                    placeholder="Short description..."
                                    className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:border-amber-500 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setEditingFieldKey(null)}
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer shrink-0"
                                  >
                                    Done
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Site-Wide Default'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SidebarNavOrderModal;
