import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Inbox,
  Receipt,
  Percent,
  Package,
  UserPlus,
  MessageSquare,
  Image as ImageIcon,
  Settings,
  Bug,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Power,
  Store,
  ExternalLink
} from 'lucide-react';

export const VendorSidebarNav = ({
  activeTab = 'overview',
  onTabChange,
  vendorProfile = {
    truckName: 'Seattle Spice Truck',
    cuisine: 'Street Food',
    avatarUrl: '',
    isOnline: true,
    ownerEmail: 'vendor@bellevue.io'
  },
  onToggleOnlineStatus,
  onLogout,
  badgeCounts = { rfps: 3, messenger: 2, bugs: 0 },
  onOpenPublicTruckPage
}) => {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vendor_sidebar_collapsed');
      return saved === 'true';
    }
    return false;
  });

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [hoveredItemId, setHoveredItemId] = useState(null);

  useEffect(() => {
    localStorage.setItem('vendor_sidebar_collapsed', String(isCollapsed));
  }, [isCollapsed]);

  // Lock body scroll when mobile drawer is active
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

  const navSections = [
    {
      sectionKey: 'core_operations',
      title: 'Core Operations',
      items: [
        {
          id: 'overview',
          label: 'Dashboard Overview',
          icon: LayoutDashboard,
          description: 'Live KPIs, fleet metrics & daily performance'
        },
        {
          id: 'rfps',
          label: 'Catering RFPs & Inquiries',
          icon: Inbox,
          badgeCount: badgeCounts.rfps,
          badgeVariant: 'red',
          description: 'Incoming bidding opportunities and custom lead RFPs'
        }
      ]
    },
    {
      sectionKey: 'financial_tools',
      title: 'Financial Tools',
      items: [
        {
          id: 'invoices',
          label: 'Invoice Builder',
          icon: Receipt,
          description: 'Square POS, custom PDF invoices & ERP sync'
        },
        {
          id: 'tax_overrides',
          label: 'Sales Tax Overrides',
          icon: Percent,
          description: 'WA DOR rate resolutions & TaxJar destination configs'
        },
        {
          id: 'packages',
          label: 'Saved Menu Packages',
          icon: Package,
          description: 'Catering bundles, guest tiers & per-person sets'
        }
      ]
    },
    {
      sectionKey: 'marketing_crm',
      title: 'Marketing & CRM',
      items: [
        {
          id: 'lead_intake',
          label: 'Manual Lead Intake',
          icon: UserPlus,
          description: 'Log inbound phone inquiries and walk-up corporate catering'
        },
        {
          id: 'messenger',
          label: 'Foodie Messenger',
          icon: MessageSquare,
          badgeCount: badgeCounts.messenger,
          badgeVariant: 'indigo',
          description: 'Direct thread communication with registered foodies'
        },
        {
          id: 'media_vault',
          label: 'Public Profile & Media',
          icon: ImageIcon,
          description: 'Live menu photos, logo branding & banner vault'
        }
      ]
    },
    {
      sectionKey: 'security_support',
      title: 'Security & Support',
      items: [
        {
          id: 'settings',
          label: 'Account & Security',
          icon: Settings,
          description: 'Vendor profile, operating schedules & RBAC controls'
        },
        {
          id: 'bug_reporter',
          label: 'System Bug Reporter',
          icon: Bug,
          badgeCount: badgeCounts.bugs,
          badgeVariant: 'amber',
          description: 'Submit runtime diagnostics & telemetry reports'
        }
      ]
    }
  ];

  const handleSelectTab = (id) => {
    if (onTabChange) {
      onTabChange(id);
    }
    if (isMobileOpen) {
      setIsMobileOpen(false);
    }
  };

  return (
    <>
      {/* ========================================================================= */}
      {/* MOBILE TOP BAR (DRAWER TRIGGER)                                           */}
      {/* ========================================================================= */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 text-white">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className="p-2 -ml-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors"
            aria-label="Open navigation sidebar"
          >
            <Menu className="w-6 h-6" />
          </button>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-amber-600 to-orange-500 flex items-center justify-center font-bold text-white shadow-sm">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <h1 className="font-semibold text-sm leading-tight tracking-tight text-slate-100 line-clamp-1">
                {vendorProfile.truckName || 'Vendor Portal'}
              </h1>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    vendorProfile.isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                <span>{vendorProfile.isOnline ? 'Active Online' : 'Currently Offline'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {badgeCounts.rfps ? (
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-rose-500 text-white">
              {badgeCounts.rfps} RFPs
            </span>
          ) : null}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MOBILE DRAWER BACKDROP                                                    */}
      {/* ========================================================================= */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ========================================================================= */}
      {/* MAIN VERTICAL SIDEBAR CONTAINER                                           */}
      {/* ========================================================================= */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col bg-slate-900 border-r border-slate-800 text-slate-200 transition-all duration-300 ease-in-out
          ${isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}
          ${isCollapsed ? 'lg:w-20' : 'lg:w-64'}
          w-72 max-w-[85vw]
        `}
      >
        {/* ------------------------------------------------------------- */}
        {/* SIDEBAR HEADER & COLLAPSE TOGGLE                              */}
        {/* ------------------------------------------------------------- */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-600 flex items-center justify-center shrink-0 shadow-md shadow-amber-950/40">
              <Store className="w-5 h-5 text-white" />
            </div>

            {(!isCollapsed || isMobileOpen) && (
              <div className="flex flex-col min-w-0 transition-opacity duration-200">
                <span className="font-bold text-sm text-slate-100 tracking-tight truncate">
                  {vendorProfile.truckName || 'Bellevue Fleet'}
                </span>
                <span className="text-[11px] text-slate-400 font-medium tracking-wide uppercase truncate">
                  Vendor Hub
                </span>
              </div>
            )}
          </div>

          {/* Desktop Toggle Button */}
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-colors"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg focus:outline-none"
            aria-label="Close navigation sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* QUICK LINK TO PUBLIC TRUCK STOREFRONT                         */}
        {/* ------------------------------------------------------------- */}
        {onOpenPublicTruckPage && (!isCollapsed || isMobileOpen) && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <button
              type="button"
              onClick={onOpenPublicTruckPage}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-amber-400 bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/20 rounded-lg transition-colors group"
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
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
          {navSections.map((section) => (
            <div key={section.sectionKey} className="space-y-1">
              {/* Category Sub-Header */}
              {(!isCollapsed || isMobileOpen) ? (
                <div className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider select-none">
                  {section.title}
                </div>
              ) : (
                <div className="h-px bg-slate-800/80 mx-2 my-2" />
              )}

              {/* Navigation Items */}
              <div className="space-y-0.5">
                {section.items.map((item) => {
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
                        onClick={() => handleSelectTab(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative
                          ${
                            isActive
                              ? 'bg-amber-500/15 text-amber-300 font-semibold shadow-inner'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                          }
                          ${isCollapsed && !isMobileOpen ? 'justify-center px-0' : ''}
                        `}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        {/* High-contrast active bar */}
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
                          <span className="truncate text-left flex-1">{item.label}</span>
                        )}

                        {/* Inline Numeric Counter Pill */}
                        {item.badgeCount && item.badgeCount > 0 ? (
                          <span
                            className={`shrink-0 text-xs px-2 py-0.5 font-bold rounded-full transition-transform group-hover:scale-105
                              ${
                                item.badgeVariant === 'red'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                  : item.badgeVariant === 'indigo'
                                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                  : item.badgeVariant === 'emerald'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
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

                      {/* Tooltip for Compact State on Desktop */}
                      {isCollapsed && !isMobileOpen && hoveredItemId === item.id && (
                        <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 pointer-events-none">
                          <div className="bg-slate-800 text-slate-100 text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xl border border-slate-700 whitespace-nowrap flex items-center gap-2">
                            <span>{item.label}</span>
                            {item.badgeCount && item.badgeCount > 0 && (
                              <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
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
          ))}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* STICKY PROFILE FOOTER & OPERATIONAL CONTROLS                  */}
        {/* ------------------------------------------------------------- */}
        <div className="p-3 border-t border-slate-800 bg-slate-900/95 shrink-0 space-y-2">
          {/* Active Business Status Toggle */}
          {(!isCollapsed || isMobileOpen) ? (
            <div className="flex items-center justify-between px-3 py-2 bg-slate-800/60 rounded-xl border border-slate-700/50">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    vendorProfile.isOnline ? 'bg-emerald-400 ring-4 ring-emerald-500/20 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-slate-200">
                    {vendorProfile.isOnline ? 'Accepting Orders' : 'Store Offline'}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {vendorProfile.isOnline ? 'Live on Bellevue map' : 'Hidden from feed'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleOnlineStatus}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 focus:ring-offset-slate-900
                  ${vendorProfile.isOnline ? 'bg-emerald-500' : 'bg-slate-700'}
                `}
                role="switch"
                aria-checked={vendorProfile.isOnline}
                aria-label="Toggle live online ordering status"
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out
                    ${vendorProfile.isOnline ? 'translate-x-4' : 'translate-x-0'}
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
                  vendorProfile.isOnline
                    ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
                title={vendorProfile.isOnline ? 'Status: Online' : 'Status: Offline'}
                aria-label="Toggle online status"
              >
                <Power className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Profile Card & Logout Trigger */}
          <div
            className={`flex items-center justify-between p-2 rounded-xl bg-slate-800/40 hover:bg-slate-800/80 transition-colors ${
              isCollapsed && !isMobileOpen ? 'flex-col gap-2 p-1.5' : ''
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {vendorProfile.avatarUrl ? (
                <img
                  src={vendorProfile.avatarUrl}
                  alt={vendorProfile.truckName}
                  className="w-8 h-8 rounded-lg object-cover ring-1 ring-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-amber-600/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-bold text-xs shrink-0">
                  {vendorProfile.truckName?.charAt(0) || 'V'}
                </div>
              )}

              {(!isCollapsed || isMobileOpen) && (
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-slate-200 truncate">
                    {vendorProfile.truckName || 'Food Truck Owner'}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate">
                    {vendorProfile.ownerEmail || 'vendor@bellevue.io'}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors focus:outline-none focus:ring-1 focus:ring-rose-500"
              title="Sign out of Vendor Portal"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
