import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart2,
  Calendar,
  Utensils,
  Settings,
  QrCode,
  Image as ImageIcon,
  Receipt,
  Bell,
  MessageSquare,
  Share2,
  ShieldCheck,
  Star,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Store,
  ExternalLink,
  Power,
  ArrowLeft,
  ChevronDown,
  Sparkles
} from 'lucide-react';
import { Truck } from '../../types';

export type TruckTabKey =
  | 'analytics'
  | 'profile'
  | 'special-offers'
  | 'qr-sign'
  | 'media'
  | 'menu'
  | 'schedule'
  | 'catering'
  | 'compliance'
  | 'social'
  | 'subscribers'
  | 'messaging'
  | 'reviews'
  | string;

export interface TruckNavItem {
  id: TruckTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
  badgeText?: string;
  badgeVariant?: 'red' | 'indigo' | 'amber' | 'emerald' | 'purple';
  liveDot?: boolean;
  description?: string;
}

export interface TruckSidebarNavProps {
  activeTab: TruckTabKey;
  onTabChange: (tabId: TruckTabKey) => void;
  truck: Truck;
  allTrucks?: Truck[];
  onSelectTruck?: (truckId: string) => void;
  badgeCounts?: {
    conflicts?: number;
    menuItems?: number;
    rfps?: number;
    messages?: number;
    subscribers?: number;
  };
  isOnline?: boolean;
  onToggleOnlineStatus?: () => void;
  onOpenPublicPage?: () => void;
  onSave?: () => void;
  isSaving?: boolean;
  onOpenQrModal?: () => void;
}

export const TruckSidebarNav: React.FC<TruckSidebarNavProps> = ({
  activeTab,
  onTabChange,
  truck,
  allTrucks = [],
  onSelectTruck,
  badgeCounts = {},
  isOnline = true,
  onToggleOnlineStatus,
  onOpenPublicPage,
  onSave,
  isSaving = false,
  onOpenQrModal
}) => {
  const navigate = useNavigate();

  // Desktop collapse state (w-64 vs w-20)
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('truck_sidebar_collapsed');
      return saved === 'true';
    }
    return false;
  });

  // Mobile drawer state
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('truck_sidebar_collapsed', String(isCollapsed));
  }, [isCollapsed]);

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

  // Flat list of operational truck management tabs
  const navItems: TruckNavItem[] = [
    {
      id: 'analytics',
      label: 'Analytics & Trends',
      icon: BarChart2,
      badgeText: 'Recharts',
      badgeVariant: 'indigo',
      description: 'Revenue velocity, popular items & sales analytics'
    },
    {
      id: 'schedule',
      label: 'Operating Schedule',
      icon: Calendar,
      badgeCount: badgeCounts.conflicts,
      badgeVariant: 'red',
      description: 'Book spots, view calendar & resolve schedule conflicts'
    },
    {
      id: 'menu',
      label: 'Menu Catalog',
      icon: Utensils,
      badgeCount: badgeCounts.menuItems,
      badgeVariant: 'indigo',
      description: 'Manage dishes, prices, categories & availability'
    },
    {
      id: 'profile',
      label: 'Basic Profile & Identity',
      icon: Settings,
      description: 'Cuisine, description, phone line & social handles'
    },
    {
      id: 'special-offers',
      label: 'Special Offers',
      icon: Sparkles,
      badgeText: truck.specialOffersEnabled === false ? 'OFF' : 'PROMO',
      badgeVariant: truck.specialOffersEnabled === false ? 'indigo' : 'amber',
      description: 'Promotional banner strip, daily specials & toggle'
    },
    {
      id: 'qr-sign',
      label: 'QR Code Studio',
      icon: QrCode,
      badgeText: 'STUDIO',
      badgeVariant: 'amber',
      description: 'Custom printable window signs & physical scan analytics'
    },
    {
      id: 'media',
      label: 'Media & Photo Vault',
      icon: ImageIcon,
      description: 'Brand logo, hero banners & dish gallery photos'
    },
    {
      id: 'catering',
      label: 'Catering RFPs & Bids',
      icon: Receipt,
      badgeCount: badgeCounts.rfps,
      badgeText: badgeCounts.rfps ? undefined : 'Marketplace',
      badgeVariant: 'amber',
      description: 'Inbound corporate bids & custom catering packages'
    },
    {
      id: 'subscribers',
      label: 'Email Alerts & Followers',
      icon: Bell,
      badgeCount: badgeCounts.subscribers,
      badgeVariant: 'indigo',
      description: 'Subscribed foodie fans & location drop broadcasts'
    },
    {
      id: 'messaging',
      label: 'Live Messenger',
      icon: MessageSquare,
      badgeCount: badgeCounts.messages,
      badgeText: badgeCounts.messages ? undefined : 'Direct Chat',
      badgeVariant: 'emerald',
      liveDot: true,
      description: 'Direct thread chats with diners & event hosts'
    },
    {
      id: 'social',
      label: 'Social Auto-Publisher',
      icon: Share2,
      badgeText: 'AI',
      badgeVariant: 'purple',
      description: 'AI-generated drop post announcements'
    },
    {
      id: 'compliance',
      label: 'Compliance Vault',
      icon: ShieldCheck,
      description: 'Health permits, commissary proof & insurance'
    },
    {
      id: 'reviews',
      label: 'Reviews & Sync',
      icon: Star,
      badgeText: 'Google & Yelp',
      badgeVariant: 'amber',
      description: 'Aggregated rating breakdown & review sync'
    }
  ];

  const handleItemClick = (id: TruckTabKey) => {
    onTabChange(id);
    if (isMobileOpen) {
      setIsMobileOpen(false);
    }
  };

  return (
    <>
      {/* ========================================================================= */}
      {/* 1. MINIMAL SUB-HEADER BAR (TOP CONTEXT, BACK LINK & TRUCK SWITCHER)        */}
      {/* ========================================================================= */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 px-4 py-3 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-w-7xl mx-auto">
          {/* Back link + Mobile drawer toggle + Truck Identity */}
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Open Manage Truck Navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Return to Vendor Portal link */}
            <button
              type="button"
              onClick={() => navigate('/portal')}
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 flex items-center gap-1.5 text-xs font-semibold"
              title="Return to main Vendor Portal"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden md:inline">Vendor Hub</span>
            </button>

            <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />

            {/* Truck Logo & Name */}
            <div className="flex items-center gap-2.5 min-w-0">
              {truck.logo ? (
                <img
                  src={truck.logo}
                  alt={truck.name}
                  className="w-8 h-8 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-amber-500 to-orange-500 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs">
                  {truck.name?.charAt(0) || 'T'}
                </div>
              )}

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                    {truck.name}
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                    <Store className="w-3 h-3" />
                    <span>Manage Deck</span>
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {truck.cuisine || 'Gourmet Food Truck'}
                </p>
              </div>
            </div>
          </div>

          {/* Action buttons & Truck Switcher Dropdown */}
          <div className="flex items-center justify-end gap-2.5 shrink-0">
            {/* Interactive Truck Switcher Dropdown */}
            {allTrucks.length > 1 && onSelectTruck && (
              <div className="relative">
                <select
                  value={truck.id}
                  onChange={(e) => onSelectTruck(e.target.value)}
                  className="appearance-none bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold py-2 pl-3 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all cursor-pointer"
                  title="Switch to another food truck in your fleet"
                >
                  {allTrucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}

            {/* Public Storefront Link */}
            {onOpenPublicPage && (
              <button
                type="button"
                onClick={onOpenPublicPage}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-xl transition-colors cursor-pointer"
                title="View public storefront listing"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Storefront</span>
              </button>
            )}

            {/* Window QR Sign Button Trigger */}
            {onOpenQrModal && (
              <button
                type="button"
                onClick={onOpenQrModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">Window QR</span>
              </button>
            )}

            {/* Save Changes button */}
            {onSave && (
              <button
                type="button"
                onClick={onSave}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. MOBILE OFF-CANVAS BACKDROP                                             */}
      {/* ========================================================================= */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm lg:hidden transition-opacity duration-200"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ========================================================================= */}
      {/* 3. VERTICAL NAVIGATION SIDEBAR (DESKTOP + MOBILE DRAWER)                 */}
      {/* ========================================================================= */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col bg-slate-900 border-r border-slate-800 text-slate-200 transition-all duration-300 ease-in-out
          ${isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}
          ${isCollapsed ? 'lg:w-20' : 'lg:w-72 xl:w-80'}
          w-80 max-w-[88vw]
        `}
      >
        {/* BRAND & SIDEBAR HEADER */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-800 shrink-0 bg-slate-900/90">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-600 flex items-center justify-center shrink-0 shadow-md shadow-amber-950/40">
              <Store className="w-5 h-5 text-white" />
            </div>

            {(!isCollapsed || isMobileOpen) && (
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-sm text-slate-100 tracking-tight truncate">
                  {truck.name || 'Food Truck'}
                </span>
                <span className="text-[11px] text-amber-400 font-semibold tracking-wide uppercase truncate">
                  Truck Deck
                </span>
              </div>
            )}
          </div>

          {/* Desktop Toggle Collapse Button */}
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          {/* Mobile Drawer Close Button */}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg focus:outline-none"
            aria-label="Close navigation sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* FLAT LIST OF OPERATIONAL TRUCK NAVIGATION TABS */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
          {(!isCollapsed || isMobileOpen) && (
            <div className="px-3 pb-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider select-none">
              Management Deck
            </div>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <div
                key={item.id}
                className="relative"
                onMouseEnter={() => setHoveredItemId(item.id)}
                onMouseLeave={() => setHoveredItemId(null)}
              >
                <button
                  type="button"
                  onClick={() => handleItemClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative text-left cursor-pointer
                    ${
                      isActive
                        ? 'bg-amber-500/15 text-amber-300 font-bold shadow-inner'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                    }
                    ${isCollapsed && !isMobileOpen ? 'justify-center px-0' : ''}
                  `}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {/* Active Indicator Bar */}
                  {isActive && (
                    <span
                      className={`absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-md bg-amber-400 ${
                        isCollapsed && !isMobileOpen ? 'hidden' : 'block'
                      }`}
                    />
                  )}

                  {/* Icon */}
                  <div
                    className={`shrink-0 transition-transform group-hover:scale-105 ${
                      isActive ? 'text-amber-400' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  {/* Label */}
                  {(!isCollapsed || isMobileOpen) && (
                    <span className="truncate flex-1">{item.label}</span>
                  )}

                  {/* Badge Pills & Live Indicators */}
                  {(!isCollapsed || isMobileOpen) && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.liveDot && (
                        <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                      )}

                      {item.badgeCount && item.badgeCount > 0 ? (
                        <span
                          className={`text-xs px-2 py-0.5 font-bold rounded-full transition-transform group-hover:scale-105
                            ${
                              item.badgeVariant === 'red'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : item.badgeVariant === 'emerald'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : item.badgeVariant === 'indigo'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                : item.badgeVariant === 'purple'
                                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }
                          `}
                        >
                          {item.badgeCount}
                        </span>
                      ) : item.badgeText ? (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 font-semibold rounded-md uppercase tracking-wider
                            ${
                              item.badgeVariant === 'emerald'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : item.badgeVariant === 'purple'
                                ? 'bg-purple-500/20 text-purple-300'
                                : item.badgeVariant === 'amber'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : item.badgeVariant === 'indigo'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                : 'bg-slate-800 text-slate-400 border border-slate-700/60'
                            }
                          `}
                        >
                          {item.badgeText}
                        </span>
                      ) : null}
                    </div>
                  )}

                  {/* Compact Badge Counter */}
                  {isCollapsed && !isMobileOpen && item.badgeCount && item.badgeCount > 0 ? (
                    <span
                      className={`absolute -top-1 -right-1 px-1.5 py-0.2 text-[10px] font-bold rounded-full
                        ${
                          item.badgeVariant === 'red'
                            ? 'bg-rose-500 text-white'
                            : item.badgeVariant === 'emerald'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-amber-500 text-white'
                        }
                      `}
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </button>

                {/* Compact Mode Tooltip */}
                {isCollapsed && !isMobileOpen && hoveredItemId === item.id && (
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 pointer-events-none">
                    <div className="bg-slate-800 text-slate-100 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xl border border-slate-700 whitespace-nowrap flex items-center gap-2">
                      <span>{item.label}</span>
                      {item.badgeCount && item.badgeCount > 0 && (
                        <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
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

        {/* OPERATIONAL ONLINE/OFFLINE STATUS FOOTER */}
        <div className="p-3 border-t border-slate-800 bg-slate-900/95 shrink-0 space-y-2">
          {onToggleOnlineStatus && (
            (!isCollapsed || isMobileOpen) ? (
              <div className="flex items-center justify-between px-3 py-2 bg-slate-800/60 rounded-xl border border-slate-700/50">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isOnline ? 'bg-emerald-400 ring-4 ring-emerald-500/20 animate-pulse' : 'bg-slate-500'
                    }`}
                  />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">
                      {isOnline ? 'Store Live' : 'Store Offline'}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {isOnline ? 'Accepting Orders' : 'Hidden on map'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleOnlineStatus}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500
                    ${isOnline ? 'bg-emerald-500' : 'bg-slate-700'}
                  `}
                  role="switch"
                  aria-checked={isOnline}
                  aria-label="Toggle online store status"
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out
                      ${isOnline ? 'translate-x-4' : 'translate-x-0'}
                    `}
                  />
                </button>
              </div>
            ) : (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={onToggleOnlineStatus}
                  className={`p-2 rounded-xl transition-colors ${
                    isOnline
                      ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                  title={isOnline ? 'Status: Live' : 'Status: Offline'}
                  aria-label="Toggle store status"
                >
                  <Power className="w-4 h-4" />
                </button>
              </div>
            )
          )}
        </div>
      </aside>
    </>
  );
};

export default TruckSidebarNav;
