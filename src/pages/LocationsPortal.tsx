import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../firebase';
import { Link, useSearchParams } from 'react-router-dom';
import { 
  MapPin, ShieldCheck, Calendar, Truck, ArrowLeft, Plus, 
  Search, CheckCircle2, AlertTriangle, Clock, Users, Compass, 
  Info, ExternalLink, RefreshCw, Zap, Volume2, ShieldAlert,
  Download, FileSpreadsheet, Layers, SlidersHorizontal, Calculator,
  Receipt, CreditCard, Building2, ChevronRight, Menu
} from 'lucide-react';
import { LocationAdminSidebar } from '../components/portal/LocationAdminSidebar';
import { UnifiedLocationManager } from '../components/locations/UnifiedLocationManager';
import { SponsoredPerksManager } from '../components/portal/SponsoredPerksManager';
import { LocationShiftSpotMasterSchedule } from '../components/portal/LocationShiftSpotMasterSchedule';
import { SiteComplianceManager } from '../components/portal/SiteComplianceManager';
import { LocationManagerDashboard } from '../components/portal/LocationManagerDashboard';
import { SpotFeeManagementPortal } from '../components/SpotFeeManagementPortal';
import { LedgerDashboardView } from '../components/admin/LedgerDashboardView';
import { SalesTaxRateLookupTool } from '../components/portal/SalesTaxRateLookupTool';
import { DriverBillingPortal } from '../components/DriverBillingPortal';
import { useTheme } from '../context/ThemeContext';

import { locationService } from '../services/locationService';
import { scheduleService } from '../services/scheduleService';
import { truckService } from '../services/truckService';
import { bookingRequestService } from '../services/bookingRequestService';
import { Location, Schedule, Truck as TruckType, BookingRequest } from '../types';

const VALID_PORTAL_TABS = ['inbox', 'blocks', 'hubs', 'perks', 'spot_fees', 'compliance', 'tax_lookup', 'ledger', 'billing'] as const;
type PortalTabId = typeof VALID_PORTAL_TABS[number];

export function LocationsPortal() {
  const { currentUser, role } = useAuth();
  const { designVariant, toggleDesignVariant } = useTheme();
  
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const initialTab: PortalTabId = (tabParam && (VALID_PORTAL_TABS as readonly string[]).includes(tabParam))
    ? (tabParam as PortalTabId)
    : 'inbox';

  // Navigation tab state matching sidebar options
  const [activeTab, setActiveTab] = useState<PortalTabId>(initialTab);
  const [hubsInitialLocationId, setHubsInitialLocationId] = useState<string | undefined>(undefined);
  const [hubsInitialTab, setHubsInitialTab] = useState<'core' | 'stalls' | 'amenities' | 'contacts' | 'perks' | 'delegation' | undefined>(undefined);

  useEffect(() => {
    if (tabParam && (VALID_PORTAL_TABS as readonly string[]).includes(tabParam)) {
      setActiveTab(tabParam as PortalTabId);
    }
  }, [tabParam]);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [locations, setLocations] = useState<Location[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [trucks, setTrucks] = useState<Record<string, TruckType>>({});
  const [pendingRequestsCount, setPendingRequestsCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    loadRegionalData();
  }, []);

  const loadRegionalData = async () => {
    setLoading(true);
    try {
      const [locs, scheds, allTrucks] = await Promise.all([
        locationService.getAllLocations(),
        scheduleService.getAllSchedules(),
        truckService.getAllTrucks(),
      ]);
      setLocations(locs);
      setSchedules(scheds);

      const truckMap: Record<string, TruckType> = {};
      allTrucks.forEach(t => { truckMap[t.id] = t; });
      setTrucks(truckMap);

      // Fetch pending requests count
      let pendingTotal = 0;
      for (const loc of locs) {
        const reqs = await bookingRequestService.getBookingRequestsByLocation(loc.id, 'pending').catch(() => []);
        pendingTotal += reqs.length;
      }
      setPendingRequestsCount(pendingTotal);

    } catch (err) {
      console.error('Failed to load location admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Today's Date String
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Calculate regional metrics
  const totalCapacitySlots = locations.reduce((sum, l) => sum + (l.maxTruckCapacity || 4), 0);
  const activeHubsCount = locations.filter(l => (l.status || 'active') === 'active').length;
  const maintenanceHubsCount = locations.filter(l => l.status === 'maintenance').length;
  
  // Today's occupancy
  const todaySchedules = schedules.filter(s => s.date === todayStr);
  const totalBookedToday = todaySchedules.length;
  const systemOccupancyRate = totalCapacitySlots > 0 ? Math.round((totalBookedToday / totalCapacitySlots) * 100) : 0;

  // Power equipped locations
  const powerEquippedLocations = locations.filter(l => 
    (l.has50AmpPower ?? l.amenities?.has50AmpPower) || (l.has30AmpPower ?? l.amenities?.has30AmpPower)
  ).length;

  // Generate and copy operational digest
  const handleCopyRegionalDigest = () => {
    const lines = [
      `=== FOOD TRUCK LOCATION OPS REPORT (${new Date().toLocaleDateString()}) ===`,
      `Total Locations: ${locations.length} (${activeHubsCount} Active, ${maintenanceHubsCount} Maintenance)`,
      `Total Stalls Capacity: ${totalCapacitySlots} stalls across location hubs`,
      `Today's Shifts Booked: ${totalBookedToday} (${systemOccupancyRate}% System Occupancy)`,
      `Power-Equipped Locations: ${powerEquippedLocations} of ${locations.length}`,
      '',
      '--- LOCATIONS & CAPACITY BREAKDOWN ---',
      ...locations.map(l => {
        const booked = schedules.filter(s => s.locationId === l.id && s.date === todayStr).length;
        const p50 = (l.has50AmpPower ?? l.amenities?.has50AmpPower) ? '50A' : '';
        const p30 = (l.has30AmpPower ?? l.amenities?.has30AmpPower) ? '30A' : '';
        const powerStr = [p50, p30].filter(Boolean).join('/') || 'No power';
        return `• ${l.name} [${l.zone || 'Regional'}]: ${booked}/${l.maxTruckCapacity || 4} Stalls today | Status: ${(l.status || 'active').toUpperCase()} | Power: ${powerStr} | Address: ${l.address}`;
      })
    ];

    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
  };

  // Helper title mapping for active module
  const moduleTitles: Record<string, { title: string; category: string; desc: string }> = {
    inbox: {
      title: 'Requests Inbox & Roster',
      category: 'Shifts & Inquiries',
      desc: 'Review, approve, and assign parking spots for incoming food truck booking requests.'
    },
    blocks: {
      title: 'Weekly Shift & Spot Master Schedule',
      category: 'Shifts & Inquiries',
      desc: 'Interactive calendar view for managing stall allocations, shift blocks, and recurring schedules.'
    },
    hubs: {
      title: 'Locations & Stalls Console',
      category: 'Spots & Locations',
      desc: 'Configure managed location hubs, satellite stall coordinates, power hookups, gates, and sponsored perks.'
    },
    perks: {
      title: 'Sponsored Perks & Coupons',
      category: 'Spots & Locations',
      desc: 'Manage property-sponsored employee meal vouchers, tenant discounts, and promotional foodie coupons.'
    },
    spot_fees: {
      title: 'Spot Fee Management Console',
      category: 'Spots & Locations',
      desc: 'Manage daily parking spot pricing, fee tiers, discount presets, and spot fee rules.'
    },
    compliance: {
      title: 'Site Standards & Compliance Vault',
      category: 'Compliance & Rules',
      desc: 'Manage city permits, fire department codes, noise level ordinances, and infraction logs.'
    },
    tax_lookup: {
      title: 'WA Sales Tax Rate Lookup',
      category: 'Compliance & Rules',
      desc: 'Real-time Department of Revenue tax rate calculator for Bellevue, Seattle, and King County locations.'
    },
    ledger: {
      title: 'Location Financial Ledger',
      category: 'Financials & Ledger',
      desc: 'Audit transaction history, collected spot fees, driver payouts, and revenue metrics.'
    },
    billing: {
      title: 'Driver Billing & Payment Vault',
      category: 'Financials & Ledger',
      desc: 'Manage credit cards, auto-pay vaults, host subscriptions, and billing preferences.'
    }
  };

  const currentModule = moduleTitles[activeTab] || moduleTitles['inbox'];

  const handleNavigateToPortalTab = (
    tabId: PortalTabId,
    locationId?: string,
    subSection?: 'core' | 'stalls' | 'amenities' | 'contacts' | 'perks' | 'delegation'
  ) => {
    if (locationId && locationId !== 'all') {
      setHubsInitialLocationId(locationId);
    }
    if (subSection) {
      setHubsInitialTab(subSection);
    }
    setActiveTab(tabId);
    setSearchParams({ tab: tabId });
  };

  if (designVariant === 'variation5') {
    const padNum = (n: number) => String(n).padStart(2, '0');
    return (
      <div className="v5-theme-scope w-full min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row lg:items-start font-sans overflow-x-clip">
        <LocationAdminSidebar
          activeTab={activeTab}
          onTabChange={(tabId) => {
            setActiveTab(tabId as any);
            setSearchParams({ tab: tabId });
          }}
          pendingCount={pendingRequestsCount}
          locationsCount={locations.length}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        <main className="flex-1 flex flex-col min-w-0 w-full p-4 sm:p-8 overflow-x-clip">
          {/* Variation 5 Header Grid */}
          <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                className="lg:hidden mt-1 p-2 border border-[var(--v5-border)] bg-[var(--v5-surface)] text-xs font-mono uppercase cursor-pointer"
                title="Open Location Admin Navigation"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div>
                <div className="v5-breadcrumbs mb-2">
                  HUBS / {currentModule.category.toUpperCase()} / {activeTab.toUpperCase()}
                </div>
                <h1 className="text-2xl sm:text-[2rem] font-extrabold tracking-[-0.04em] leading-tight">
                  {currentModule.title}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentUser?.email && (
                <div className="v5-admin-account hidden sm:block">
                  HOST: {currentUser.email}
                </div>
              )}
              <button
                type="button"
                onClick={toggleDesignVariant}
                className="v5-btn v5-btn-secondary"
                title="Switch back to Original Design"
              >
                Theme: Variation 5
              </button>
              <button
                type="button"
                onClick={handleCopyRegionalDigest}
                className="v5-btn v5-btn-secondary"
              >
                {copiedReport ? 'Copied' : 'Report'}
              </button>
              <button
                type="button"
                onClick={loadRegionalData}
                disabled={loading}
                className="v5-btn"
              >
                {loading ? 'Syncing...' : 'Sync'}
              </button>
            </div>
          </header>

          {/* Variation 5 4-Column Stats Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
            <div className="v5-stat-card">
              <span className="v5-label mb-2">Managed Hubs</span>
              <div className="v5-stat-val">{padNum(locations.length)}</div>
            </div>
            <div className="v5-stat-card">
              <span className="v5-label mb-2">Stalls</span>
              <div className="v5-stat-val">{padNum(totalCapacitySlots)}</div>
            </div>
            <div className="v5-stat-card">
              <span className="v5-label mb-2">Today's Roster</span>
              <div className="v5-stat-val">{padNum(totalBookedToday)}</div>
            </div>
            <div className="v5-stat-card">
              <span className="v5-label mb-2">Power Equipped</span>
              <div className="v5-stat-val">{padNum(powerEquippedLocations)}/{padNum(locations.length)}</div>
            </div>
          </div>

          {/* Selected Module Workspace Container */}
          <div className="flex-1 w-full min-w-0">
            {activeTab === 'inbox' && (
              <LocationManagerDashboard
                onNavigateToCalendar={(locId) => handleNavigateToPortalTab('blocks', locId)}
                onNavigateToPortalTab={handleNavigateToPortalTab}
              />
            )}
            {activeTab === 'blocks' && (
              <div className="space-y-6">
                <LocationShiftSpotMasterSchedule
                  initialLocationId={hubsInitialLocationId}
                  onSchedulesUpdated={loadRegionalData}
                />
              </div>
            )}
            {activeTab === 'hubs' && (
              <div className="space-y-6">
                <UnifiedLocationManager
                  initialLocationId={hubsInitialLocationId}
                  initialTab={hubsInitialTab}
                  onSaved={() => loadRegionalData()}
                  onOpenStandalonePerks={(locId) => handleNavigateToPortalTab('perks', locId)}
                />
              </div>
            )}
            {activeTab === 'perks' && (
              <div className="space-y-6">
                <SponsoredPerksManager
                  mode="standalone"
                  initialLocationId={hubsInitialLocationId}
                  locations={locations}
                  onSaved={() => loadRegionalData()}
                  onOpenInDirectory={(locId) => handleNavigateToPortalTab('hubs', locId, 'core')}
                />
              </div>
            )}
            {activeTab === 'spot_fees' && (
              <div className="space-y-6">
                <SpotFeeManagementPortal locationId={hubsInitialLocationId || locations[0]?.id || 'loc_bellevue'} />
              </div>
            )}
            {activeTab === 'compliance' && (
              <div className="space-y-6">
                <SiteComplianceManager
                  locations={locations}
                  trucks={trucks}
                  schedules={schedules}
                  onRefreshData={loadRegionalData}
                />
              </div>
            )}
            {activeTab === 'tax_lookup' && (
              <div className="space-y-6">
                <SalesTaxRateLookupTool />
              </div>
            )}
            {activeTab === 'ledger' && (
              <div className="space-y-6">
                <LedgerDashboardView locationId={hubsInitialLocationId} />
              </div>
            )}
            {activeTab === 'billing' && (
              <div className="space-y-6">
                <DriverBillingPortal />
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row lg:items-start bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-x-clip">
      {/* Left Docked Accordion Sidebar (Responsive Drawer on Mobile) */}
      <LocationAdminSidebar
        activeTab={activeTab}
        onTabChange={(tabId) => {
          setActiveTab(tabId as any);
          setSearchParams({ tab: tabId });
        }}
        pendingCount={pendingRequestsCount}
        locationsCount={locations.length}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Viewport */}
      <main className="flex-1 flex flex-col min-w-0 w-full overflow-x-clip">
        {/* Top Contextual Header & Actions */}
        <header className="sticky top-14 sm:top-16 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
            <div className="flex items-start gap-2.5 min-w-0">
              {/* Mobile Sidebar Hamburger Trigger */}
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                className="lg:hidden mt-0.5 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 text-xs font-bold shrink-0 cursor-pointer"
                title="Open Location Admin Navigation"
                aria-label="Open Location Admin Navigation"
              >
                <Menu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="hidden xs:inline">Menu</span>
                {pendingRequestsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-white font-bold tabular-nums">
                    {pendingRequestsCount}
                  </span>
                )}
              </button>

              <div className="min-w-0 flex-1">
                {/* Contextual Breadcrumb */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium mb-1">
                  <Link to="/locations" className="hover:text-indigo-600 transition-colors flex items-center gap-1 shrink-0">
                    <ArrowLeft className="h-3 w-3" /> Public Hubs
                  </Link>
                  <ChevronRight className="h-3 w-3 text-slate-300 dark:text-slate-600 shrink-0" />
                  <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">{currentModule.category}</span>
                  <ChevronRight className="h-3 w-3 text-slate-300 dark:text-slate-600 shrink-0" />
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 truncate">{currentModule.title}</span>
                </div>

                <h1 className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2 truncate">
                  {currentModule.title}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl line-clamp-1 sm:line-clamp-none">
                  {currentModule.desc}
                </p>
              </div>
            </div>

            {/* Quick Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="hidden md:block bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl text-xs">
                <span className="text-slate-400 font-semibold block text-[9px] uppercase tracking-wider">Host Account</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[160px] block">{currentUser?.email}</span>
              </div>

              <button
                type="button"
                onClick={toggleDesignVariant}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 rounded-xl text-xs font-bold transition-all border border-amber-300 dark:border-amber-700 cursor-pointer"
                title="Switch between Original Design and Variation 5 Theme"
              >
                <span>Theme: Original</span>
              </button>

              <button
                type="button"
                onClick={handleCopyRegionalDigest}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-all border border-slate-200 dark:border-slate-700 cursor-pointer"
                title="Copy operational summary of all locations and today's roster"
              >
                {copiedReport ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-800 dark:text-emerald-300">Report Copied</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="h-3.5 w-3.5 text-slate-600 dark:text-slate-400" />
                    <span className="hidden xs:inline">Copy Ops Report</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={loadRegionalData}
                disabled={loading}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh Data</span>
              </button>
            </div>
          </div>

          {/* High-Density 4-Column KPI Metric Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 mt-3 sm:mt-4 pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800/80">
            {/* KPI 1 */}
            <div className="p-2.5 sm:p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">Managed Hubs</span>
                <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums">
                  {locations.length} <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">({activeHubsCount} active)</span>
                </div>
              </div>
              <MapPin className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            </div>

            {/* KPI 2 */}
            <div className="p-2.5 sm:p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">Parking Stalls</span>
                <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums">
                  {totalCapacitySlots} <span className="text-xs text-slate-500 font-normal">Capacity</span>
                </div>
              </div>
              <Truck className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
            </div>

            {/* KPI 3 */}
            <div className="p-2.5 sm:p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">Today's Occupancy</span>
                <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums">
                  {systemOccupancyRate}% <span className="text-xs text-slate-500 font-normal">({totalBookedToday} booked)</span>
                </div>
              </div>
              <Calendar className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            {/* KPI 4 */}
            <div className="p-2.5 sm:p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">Power Setup</span>
                <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums">
                  {powerEquippedLocations} <span className="text-xs text-blue-600 dark:text-blue-400 font-bold">/ {locations.length} Hubs</span>
                </div>
              </div>
              <Zap className="h-4 w-4 text-amber-500 shrink-0" />
            </div>
          </div>
        </header>

        {/* Selected Module Workspace Container */}
        <div className="p-3.5 sm:p-6 lg:p-8 flex-1 w-full max-w-7xl mx-auto min-w-0 overflow-x-hidden">
          {/* View 1: Shift Requests Inbox */}
          {activeTab === 'inbox' && (
            <LocationManagerDashboard 
              onNavigateToCalendar={(locId) => handleNavigateToPortalTab('blocks', locId)}
              onNavigateToPortalTab={handleNavigateToPortalTab}
            />
          )}

          {/* View 2: Weekly Shift Master Calendar */}
          {activeTab === 'blocks' && (
            <div className="space-y-6">
              <LocationShiftSpotMasterSchedule
                initialLocationId={hubsInitialLocationId}
                onSchedulesUpdated={loadRegionalData}
              />
            </div>
          )}

          {/* View 3: Unified Locations & Stalls Console */}
          {activeTab === 'hubs' && (
            <div className="space-y-6">
              <UnifiedLocationManager 
                initialLocationId={hubsInitialLocationId}
                initialTab={hubsInitialTab}
                onSaved={() => loadRegionalData()}
                onOpenStandalonePerks={(locId) => handleNavigateToPortalTab('perks', locId)}
              />
            </div>
          )}

          {/* View 3B: Standalone Sponsored Perks & Coupons Manager */}
          {activeTab === 'perks' && (
            <div className="space-y-6">
              <SponsoredPerksManager
                mode="standalone"
                initialLocationId={hubsInitialLocationId}
                locations={locations}
                onSaved={() => loadRegionalData()}
                onOpenInDirectory={(locId) => handleNavigateToPortalTab('hubs', locId, 'core')}
              />
            </div>
          )}

          {/* View 4: Spot Fee Management */}
          {activeTab === 'spot_fees' && (
            <div className="space-y-6">
              <SpotFeeManagementPortal locationId={hubsInitialLocationId || locations[0]?.id || 'loc_bellevue'} />
            </div>
          )}

          {/* View 5: Site Compliance & Rules */}
          {activeTab === 'compliance' && (
            <div className="space-y-6">
              <SiteComplianceManager 
                locations={locations}
                trucks={trucks}
                schedules={schedules}
                onRefreshData={loadRegionalData}
              />
            </div>
          )}

          {/* View 6: Sales Tax Lookup Tool */}
          {activeTab === 'tax_lookup' && (
            <div className="space-y-6">
              <SalesTaxRateLookupTool />
            </div>
          )}

          {/* View 7: Financial Ledger */}
          {activeTab === 'ledger' && (
            <div className="space-y-6">
              <LedgerDashboardView locationId={hubsInitialLocationId} />
            </div>
          )}

          {/* View 8: Driver Billing Portal */}
          {activeTab === 'billing' && (
            <div className="space-y-6">
              <DriverBillingPortal />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
