import React, { useState, useEffect } from 'react';
import { useAuth } from '../firebase';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  ShieldCheck, Truck, MapPin, Users, Settings, Plus, Edit2, 
  Trash2, ExternalLink, Search, CheckCircle2, AlertTriangle, 
  RefreshCw, UserCheck, ShieldAlert, Key, Filter, Check, X,
  BarChart2, UtensilsCrossed, CreditCard, Calculator, Receipt, Heart, History, Activity, Globe, Send, Server, Mail, QrCode, Smartphone, Layers, Tag, Sparkles, Grid, ArrowLeft
} from 'lucide-react';
import { TruckQrCodeStudioModal } from '../components/trucks/TruckQrCodeStudioModal';
import { truckService } from '../services/truckService';
import { locationService } from '../services/locationService';
import { scheduleService } from '../services/scheduleService';
import { userService } from '../services/userService';
import { Truck as TruckType, Location, Schedule, UserProfile, UserRole } from '../types';
import { UnifiedLocationManager } from '../components/locations/UnifiedLocationManager';
import { GlobalLocationManagerDirectory } from '../components/admin/GlobalLocationManagerDirectory';
import { SiteVisitorLogModule } from '../components/admin/SiteVisitorLogModule';
import { CateringDispatchConsole } from '../components/admin/CateringDispatchConsole';
import { AnalyticsDashboard } from '../components/admin/AnalyticsDashboard';
import { MasterAdminOverridePanel } from '../components/admin/MasterAdminOverridePanel';
import { FinancialIntegrationsSettings } from '../components/admin/FinancialIntegrationsSettings';
import { AdminBugTracker } from '../components/admin/AdminBugTracker';
import { TaxDiagnosticReportTool } from '../components/admin/TaxDiagnosticReportTool';
import { LedgerDashboardView } from '../components/admin/LedgerDashboardView';
import { RecentLoginHistoryTable } from '../components/admin/RecentLoginHistoryTable';
import { NavigationCmsModal } from '../components/admin/NavigationCmsModal';
import { SidebarNavOrderModal } from '../components/admin/SidebarNavOrderModal';
import { SiteCopyCmsStudio } from '../components/admin/SiteCopyCmsStudio';
import { AdminSeoCmsTab } from '../components/admin/AdminSeoCmsTab';
import { MasterCrmMarketingConsole } from '../components/admin/MasterCrmMarketingConsole';
import { GatewaySettingsConsole } from '../components/admin/GatewaySettingsConsole';
import { AdminCustomNavHeader } from '../components/admin/AdminCustomNavHeader';
import { SidebarNavigation } from '../components/admin/SidebarNavigation';
import { AdminMobileBottomNav } from '../components/admin/AdminMobileBottomNav';
import { AdminQuickActionsFloatingMenu } from '../components/admin/AdminQuickActionsFloatingMenu';
import { RecentActivityWidget } from '../components/admin/RecentActivityWidget';
import { QrCodeManagementConsole } from '../components/admin/QrCodeManagementConsole';
import { PlatformDashboardAppGrid } from '../components/admin/PlatformDashboardAppGrid';
import { MobileWebsiteBuilderStudio } from '../components/admin/MobileWebsiteBuilderStudio';
import { GhostNetworkStudio } from '../components/admin/GhostNetworkStudio';
import { MasterUserAdministrationModule } from '../components/admin/MasterUserAdministrationModule';
import { AdminNotificationCenter } from '../components/admin/AdminNotificationCenter';
import { DailyDispatchSummaryWidget } from '../components/admin/DailyDispatchSummaryWidget';
import { TradingCardManagementPortal } from '../components/admin/TradingCardManagementPortal';
import { AdminClassifiedsConsole } from '../components/admin/AdminClassifiedsConsole';
import { FoodiePortalManagerConsole } from '../components/admin/FoodiePortalManagerConsole';
import { EmailTemplateStudio } from '../components/admin/EmailTemplateStudio';
import { NavScalingProvider } from '../context/NavScalingContext';
import { useMobileLayout } from '../context/MobileLayoutContext';
import { pingTruckProfilePublished } from '../utils/sitemapGenerator';

export function AdminPortal() {
  const { currentUser, role, isSuperAdmin, isRealSuperAdmin, viewAsRole, setViewAsRole } = useAuth();
  const { config: mobileConfig, toggleMobileTheme, isSaving: isSavingMobileConfig } = useMobileLayout();
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<'dashboard' | 'all-apps' | 'email-studio' | 'foodie-portal' | 'classifieds' | 'mobile-builder' | 'ghost-studio' | 'trading-cards' | 'trucks' | 'locations' | 'location-managers' | 'visitor-log' | 'users' | 'login-history' | 'catering' | 'crm-marketing' | 'messaging-gateway' | 'system' | 'analytics' | 'overrides' | 'integrations' | 'bugs' | 'tax-diagnostic' | 'ledger' | 'cms-studio' | 'seo-cms' | 'activity-stream' | 'qr-studio'>('dashboard');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'tax-diagnostic' || params.get('tool') === 'tax-diagnostic') {
      setActiveTab('tax-diagnostic');
    } else if (tabParam === 'all-apps') {
      setActiveTab('all-apps');
    } else if (tabParam === 'email-studio') {
      setActiveTab('email-studio');
    } else if (tabParam === 'foodie-portal') {
      setActiveTab('foodie-portal');
    } else if (tabParam === 'classifieds') {
      setActiveTab('classifieds');
    } else if (tabParam === 'mobile-builder') {
      setActiveTab('mobile-builder');
    } else if (tabParam === 'ghost-studio') {
      setActiveTab('ghost-studio');
    } else if (tabParam === 'trading-cards') {
      setActiveTab('trading-cards');
    }
  }, [location.search]);
  
  // Data states
  const [trucks, setTrucks] = useState<TruckType[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Search & filters
  const [truckSearch, setTruckSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');

  // Reassign owner modal
  const [reassignTarget, setReassignTarget] = useState<TruckType | null>(null);
  const [newOwnerUid, setNewOwnerUid] = useState('');
  const [reassigning, setReassigning] = useState(false);
  const [qrStudioTruck, setQrStudioTruck] = useState<TruckType | null>(null);

  // Delete truck modal
  const [truckToDelete, setTruckToDelete] = useState<TruckType | null>(null);
  const [deletingTruck, setDeletingTruck] = useState(false);

  // Create new truck modal for super admin
  const [showCreateTruckModal, setShowCreateTruckModal] = useState(false);
  const [newTruckName, setNewTruckName] = useState('');
  const [newTruckCuisine, setNewTruckCuisine] = useState('');
  const [newTruckDescription, setNewTruckDescription] = useState('');
  const [newTruckOwnerId, setNewTruckOwnerId] = useState('');
  const [creatingTruck, setCreatingTruck] = useState(false);

  // User role update state
  const [updatingUserRoleUid, setUpdatingUserRoleUid] = useState<string | null>(null);

  // Navigation CMS modal
  const [showNavigationCmsModal, setShowNavigationCmsModal] = useState(false);
  const [showSidebarNavOrderModal, setShowSidebarNavOrderModal] = useState(false);

  const [selectedCateringRequestId, setSelectedCateringRequestId] = useState<string | null>(null);

  useEffect(() => {
    loadPlatformData();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    const reqIdParam = params.get('requestId');
    if (reqIdParam) {
      setSelectedCateringRequestId(reqIdParam);
    }
    if (tabParam && ['dashboard', 'all-apps', 'email-studio', 'foodie-portal', 'classifieds', 'mobile-builder', 'ghost-studio', 'trading-cards', 'trucks', 'locations', 'location-managers', 'visitor-log', 'users', 'login-history', 'catering', 'crm-marketing', 'messaging-gateway', 'system', 'analytics', 'overrides', 'integrations', 'bugs', 'tax-diagnostic', 'ledger', 'cms-studio', 'seo-cms', 'activity-stream', 'qr-studio'].includes(tabParam)) {
      setActiveTab(tabParam as any);
    }
  }, [location.search]);

  const loadPlatformData = async () => {
    setLoading(true);
    try {
      const [allTrucks, allLocs, allSchedules, allUsers] = await Promise.all([
        truckService.getAllTrucks().catch(() => [] as TruckType[]),
        locationService.getAllLocations().catch(() => [] as Location[]),
        scheduleService.getAllSchedules().catch(() => [] as Schedule[]),
        userService.getAllUsers().catch(() => [] as UserProfile[]),
      ]);
      setTrucks(allTrucks);
      setLocations(allLocs);
      setSchedules(allSchedules);
      setUsers(allUsers);
    } catch (err: any) {
      console.error('Failed to load platform data:', err);
      showFeedback('error', 'Error loading platform resources: ' + (err.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setActionFeedback({ type, message });
    setTimeout(() => setActionFeedback(null), 4500);
  };

  // Reassign truck owner
  const handleReassignOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignTarget || !newOwnerUid) return;
    setReassigning(true);
    try {
      await truckService.updateTruck(reassignTarget.id, { ownerId: newOwnerUid });
      showFeedback('success', `Food Truck "${reassignTarget.name}" was successfully reassigned to new owner.`);
      setReassignTarget(null);
      setNewOwnerUid('');
      await loadPlatformData();
    } catch (err: any) {
      console.error('Failed to reassign truck owner:', err);
      showFeedback('error', 'Reassign failed: ' + (err.message || 'Permission denied'));
    } finally {
      setReassigning(false);
    }
  };

  // Delete truck
  const handleDeleteTruck = async () => {
    if (!truckToDelete) return;
    setDeletingTruck(true);
    try {
      await truckService.deleteTruck(truckToDelete.id);
      showFeedback('success', `Truck "${truckToDelete.name}" permanently deleted.`);
      setTruckToDelete(null);
      await loadPlatformData();
    } catch (err: any) {
      console.error('Failed to delete truck:', err);
      showFeedback('error', 'Deletion failed: ' + (err.message || 'Permission denied'));
    } finally {
      setDeletingTruck(false);
    }
  };

  // Super Admin Create Truck
  const handleCreateTruck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTruckName.trim() || !newTruckCuisine.trim()) {
      showFeedback('error', 'Truck name and cuisine are required.');
      return;
    }
    const targetOwner = newTruckOwnerId || currentUser?.uid;
    if (!targetOwner) {
      showFeedback('error', 'A valid owner must be designated.');
      return;
    }

    setCreatingTruck(true);
    try {
      const createdTruckId = await truckService.createTruck({
        name: newTruckName.trim(),
        cuisine: newTruckCuisine.trim(),
        description: newTruckDescription.trim() || 'Authentic mobile kitchen serving Greater Bellevue.',
        ownerId: targetOwner,
        priceCategory: '$$',
      });

      // Dispatch real-time search console ping for new truck profile
      if (createdTruckId) {
        pingTruckProfilePublished(createdTruckId, newTruckName.trim()).catch((err) => {
          console.warn('Search console ping for admin truck creation non-critical notification:', err);
        });
      }

      showFeedback('success', `Food truck "${newTruckName}" successfully created.`);
      setShowCreateTruckModal(false);
      setNewTruckName('');
      setNewTruckCuisine('');
      setNewTruckDescription('');
      setNewTruckOwnerId('');
      await loadPlatformData();
    } catch (err: any) {
      console.error('Failed to create truck:', err);
      showFeedback('error', 'Create failed: ' + (err.message || 'Permission denied'));
    } finally {
      setCreatingTruck(false);
    }
  };

  // Update user role
  const handleRoleChange = async (targetUser: UserProfile, newRole: UserRole) => {
    if (targetUser.role === newRole) return;
    setUpdatingUserRoleUid(targetUser.uid);
    try {
      await userService.updateUserRole(targetUser.uid, newRole, targetUser.assignedLocations);
      showFeedback('success', `Updated ${targetUser.email} role to ${newRole.replace('_', ' ').toUpperCase()}`);
      setUsers(prev => prev.map(u => u.uid === targetUser.uid ? { ...u, role: newRole, isAdmin: newRole === 'super_admin' } : u));
    } catch (err: any) {
      console.error('Failed to update user role:', err);
      showFeedback('error', 'Role update failed: ' + (err.message || 'Permission denied'));
    } finally {
      setUpdatingUserRoleUid(null);
    }
  };

  const filteredTrucks = trucks.filter(t => {
    const q = truckSearch.toLowerCase();
    const owner = users.find(u => u.uid === t.ownerId);
    return (
      t.name.toLowerCase().includes(q) ||
      t.cuisine.toLowerCase().includes(q) ||
      (owner?.email && owner.email.toLowerCase().includes(q))
    );
  });

  const filteredUsers = users.filter(u => {
    const q = userSearch.toLowerCase();
    return (
      u.email.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  // Calculate metrics
  const totalTruckOwners = users.filter(u => u.role === 'truck_owner').length;
  const totalLocationAdmins = users.filter(u => u.role === 'location_admin').length;
  const totalSuperAdmins = users.filter(u => u.role === 'super_admin').length;

  return (
    <NavScalingProvider>
      {/* MOBILE ALTERNATIVE NAVIGATION (iOS BOTTOM TAB BAR & MORE APPS GRID) */}
      <AdminMobileBottomNav
        activeTab={activeTab}
        onTabChange={(tabId: string) => setActiveTab(tabId as any)}
        trucksCount={trucks.length}
        locationsCount={locations.length}
        usersCount={users.length}
        rfpCount={schedules.length}
      />

      {/* Master Site Administration Main Layout */}
      <div className="flex flex-col lg:flex-row items-start gap-6 pb-24 lg:pb-0">
        {/* Left Navigation Sidebar Rail (Desktop Only) */}
        <SidebarNavigation 
          activeTab={activeTab} 
          onTabChange={(tabId: string) => setActiveTab(tabId as any)}
          trucksCount={trucks.length}
          locationsCount={locations.length}
          usersCount={users.length}
          rfpCount={schedules.length}
        />

        {/* Right Main Content Pane */}
        <div className="flex-1 w-full min-w-0 space-y-5">
          {/* Streamlined Single-Row Command Header */}
          <header className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:flex p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                    Master Site Administration
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30">
                    Tier 1 Admin
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {currentUser?.email}
                </p>
              </div>
            </div>

            {/* Focused Global Controls Only (No Duplicate Nav Soup) */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <AdminNotificationCenter
                onSelectCateringRequest={(reqId) => {
                  setSelectedCateringRequestId(reqId);
                  setActiveTab('catering');
                  navigate(`/admin?tab=catering&requestId=${reqId}`);
                }}
                onSelectCancellation={(reqId) => {
                  setSelectedCateringRequestId(reqId);
                  setActiveTab('catering');
                  navigate(`/admin?tab=catering&requestId=${reqId}`);
                }}
                onSelectUserJoin={(_uid, email) => {
                  if (email) setUserSearch(email);
                  setActiveTab('users');
                  navigate('/admin?tab=users');
                }}
                onNavigateToTab={(tab, ctx) => {
                  if (ctx?.requestId) {
                    setSelectedCateringRequestId(ctx.requestId);
                    navigate(`/admin?tab=${tab}&requestId=${ctx.requestId}`);
                  } else {
                    navigate(`/admin?tab=${tab}`);
                  }
                  setActiveTab(tab as any);
                }}
              />

              <button
                type="button"
                onClick={() => setActiveTab(activeTab === 'all-apps' ? 'dashboard' : 'all-apps')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors border cursor-pointer ${
                  activeTab === 'all-apps'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
                title="Open 21-module All Apps Launchpad"
              >
                <Grid className="h-3.5 w-3.5" />
                <span>All Apps</span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={mobileConfig.mobileThemeEnabled}
                disabled={isSavingMobileConfig}
                onClick={async () => {
                  const nextState = !mobileConfig.mobileThemeEnabled;
                  try {
                    await toggleMobileTheme(nextState);
                    showFeedback(
                      'success',
                      nextState
                        ? 'Mobile Theme (/m) is now ENABLED for production visitors.'
                        : 'Mobile Theme (/m) has been DISABLED. All visitors now use the standard site.'
                    );
                  } catch (err: any) {
                    showFeedback('error', 'Failed to update Mobile Theme setting: ' + (err.message || 'Unknown error'));
                  }
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors border bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
                title="Toggle the /m mobile theme across the site"
              >
                <span>Mobile Theme</span>
                <span
                  className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                    mobileConfig.mobileThemeEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-2xs transition-transform ${
                      mobileConfig.mobileThemeEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={loadPlatformData}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
            </div>
          </header>

          {/* Action Feedback Banner */}
          {actionFeedback && (
            <div className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-all ${
              actionFeedback.type === 'success' 
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800' 
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
            }`}>
              {actionFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
              )}
              <span>{actionFeedback.message}</span>
            </div>
          )}

          {/* Active Tab Views */}
          {activeTab === 'dashboard' && (
            <DailyDispatchSummaryWidget
              trucks={trucks}
              users={users}
              locationsCount={locations.length}
              schedulesCount={schedules.length}
              onSelectCateringRequest={(reqId) => {
                setSelectedCateringRequestId(reqId);
                setActiveTab('catering');
                navigate(`/admin?tab=catering&requestId=${reqId}`);
              }}
              onSelectUser={(email) => {
                if (email) setUserSearch(email);
                setActiveTab('users');
                navigate('/admin?tab=users');
              }}
              onNavigateTab={(tab) => {
                setActiveTab(tab as any);
                navigate(`/admin?tab=${tab}`);
              }}
            />
          )}

          {activeTab === 'all-apps' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <Grid className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">All Admin Apps &amp; Modules</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Visual icon launchpad for all 21 platform tools</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Operations Overview</span>
                </button>
              </div>
              <PlatformDashboardAppGrid 
                onNavigateTab={(tab) => setActiveTab(tab as any)} 
                userId={currentUser?.email || 'Gourminis@gmail.com'}
                trucksCount={trucks.length}
                locationsCount={locations.length}
                usersCount={users.length}
              />
            </div>
          )}

          {activeTab === 'email-studio' && (
            <EmailTemplateStudio
              currentAdminEmail={currentUser?.email || 'gourminis@gmail.com'}
            />
          )}

          {activeTab === 'foodie-portal' && (
            <FoodiePortalManagerConsole
              currentAdminEmail={currentUser?.email || 'Gourminis@gmail.com'}
              onNavigateAdminTab={(tab) => setActiveTab(tab as any)}
            />
          )}

          {activeTab === 'classifieds' && (
            <AdminClassifiedsConsole
              currentAdminUid={currentUser?.uid || 'super_admin'}
              currentAdminEmail={currentUser?.email || 'Gourminis@gmail.com'}
            />
          )}

          {activeTab === 'mobile-builder' && (
            <MobileWebsiteBuilderStudio />
          )}

          {activeTab === 'ghost-studio' && (
            <GhostNetworkStudio
              trucks={trucks}
              locations={locations}
              schedules={schedules}
              users={users}
              currentUserUid={currentUser?.uid || ''}
              currentUserEmail={currentUser?.email || 'Gourminis@gmail.com'}
              onRefreshPlatformData={loadPlatformData}
            />
          )}

          {activeTab === 'trading-cards' && (
            <TradingCardManagementPortal
              trucks={trucks}
              users={users}
              currentAdminEmail={currentUser?.email || 'Gourminis@gmail.com'}
            />
          )}

          {activeTab === 'activity-stream' && (
            <RecentActivityWidget onNavigateTab={(tab) => setActiveTab(tab as any)} />
          )}

          {activeTab === 'qr-studio' && (
            <QrCodeManagementConsole
              trucks={trucks}
              onEditQrConfig={(truck) => setQrStudioTruck(truck)}
              onCreateNewQr={() => {
                if (trucks.length > 0) setQrStudioTruck(trucks[0]);
              }}
            />
          )}

          {activeTab === 'trucks' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={truckSearch}
                onChange={(e) => setTruckSearch(e.target.value)}
                placeholder="Search by truck name, cuisine, or owner email..."
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <button
              onClick={() => setShowCreateTruckModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-xs transition-colors"
            >
              <Plus className="h-4 w-4" /> Add Food Truck
            </button>
          </div>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-500">
              <RefreshCw className="h-8 w-8 animate-spin mx-auto text-indigo-600 mb-3" />
              <p className="text-sm">Loading all food trucks across platform...</p>
            </div>
          ) : filteredTrucks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-500 space-y-3">
              <Truck className="h-10 w-10 mx-auto text-slate-400" />
              <p className="text-base font-semibold text-slate-800">No Food Trucks Found</p>
              <p className="text-sm text-slate-500 max-w-sm mx-auto">
                No food trucks match your current search query.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 text-xs font-semibold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-4">Food Truck</th>
                      <th className="px-6 py-4">Cuisine & Price</th>
                      <th className="px-6 py-4">Owner Account</th>
                      <th className="px-6 py-4">Active Schedules</th>
                      <th className="px-6 py-4 text-right">Master Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredTrucks.map((truck) => {
                      const ownerProfile = users.find(u => u.uid === truck.ownerId);
                      const truckSchedules = schedules.filter(s => s.truckId === truck.id);

                      return (
                        <tr key={truck.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              {truck.logo ? (
                                <img 
                                  src={truck.logo} 
                                  alt={truck.name} 
                                  className="w-10 h-10 rounded-lg object-cover border border-slate-200" 
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-bold">
                                  {truck.name.charAt(0)}
                                </div>
                              )}
                              <div>
                                <Link
                                  to={`/portal/truck/${truck.id}`}
                                  className="font-semibold text-slate-900 hover:text-indigo-600 flex items-center gap-1.5"
                                >
                                  <span>{truck.name}</span>
                                  <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                                </Link>
                                <span className="text-xs text-slate-500 line-clamp-1 max-w-xs">{truck.description}</span>
                              </div>
                            </div>
                          </td>

                          <td className="px-6 py-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
                              {truck.cuisine}
                            </span>
                            <span className="ml-2 text-xs font-semibold text-slate-500">
                              {truck.priceCategory || '$$'}
                            </span>
                          </td>

                          <td className="px-6 py-4">
                            <div className="space-y-0.5">
                              <span className="font-medium text-slate-900 block text-xs">
                                {ownerProfile?.name || 'Owner UID'}
                              </span>
                              <span className="text-xs text-slate-500 block truncate max-w-[200px]">
                                {ownerProfile?.email || truck.ownerId}
                              </span>
                            </div>
                          </td>

                          <td className="px-6 py-4">
                            <span className="text-xs font-medium text-slate-700 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-md">
                              {truckSchedules.length} dates scheduled
                            </span>
                          </td>

                          <td className="px-6 py-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => setQrStudioTruck(truck)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                                title="Generate Window QR Code Sign"
                              >
                                <QrCode className="h-3.5 w-3.5 text-amber-600" />
                                <span>QR Sign</span>
                              </button>

                              <button
                                onClick={() => {
                                  setReassignTarget(truck);
                                  setNewOwnerUid(truck.ownerId);
                                }}
                                className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors inline-flex items-center gap-1"
                                title="Reassign owner"
                              >
                                <UserCheck className="h-3.5 w-3.5" /> Reassign
                              </button>

                              <Link
                                to={`/portal/truck/${truck.id}`}
                                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center gap-1"
                              >
                                <Edit2 className="h-3.5 w-3.5" /> Edit
                              </Link>

                              <button
                                onClick={() => setTruckToDelete(truck)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Delete food truck"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Regional Hubs & Locations */}
      {activeTab === 'locations' && (
        <div className="space-y-4">
          <UnifiedLocationManager />
        </div>
      )}

      {/* Tab: Global Location Manager Directory */}
      {activeTab === 'location-managers' && (
        <div className="space-y-4">
          <GlobalLocationManagerDirectory
            onShowNotification={(type, message) => setActionFeedback({ type, message })}
          />
        </div>
      )}

      {/* Tab: Site Visitor Log & Google Maps API Analytics */}
      {activeTab === 'visitor-log' && (
        <div className="space-y-4">
          <SiteVisitorLogModule
            onShowNotification={(type, message) => setActionFeedback({ type, message })}
          />
        </div>
      )}

      {/* Tab 3: Master User Administration & RBAC Matrix */}
      {activeTab === 'users' && (
        <MasterUserAdministrationModule
          users={users}
          trucks={trucks}
          locations={locations}
          currentUserUid={currentUser?.uid}
          currentUserEmail={currentUser?.email || 'Gourminis@gmail.com'}
          initialSearch={userSearch}
          onUsersChange={setUsers}
          onRefreshPlatformData={loadPlatformData}
          onShowFeedback={showFeedback}
        />
      )}

      {/* Tab: Recent Login History & Auth Audits */}
      {activeTab === 'login-history' && (
        <div className="space-y-6">
          <RecentLoginHistoryTable onSelectUser={(uid) => {
            setUserSearch(uid);
            setActiveTab('users');
          }} />
        </div>
      )}

      {/* Tab 4: System Configurations */}
      {activeTab === 'system' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Bellevue Mobile Vendor Platform Policies</h3>
              <p className="text-xs text-slate-500 mt-1">
                Administrative parameters and city-wide municipal compliance rules enforced across the platform.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Mobile Theme Production Switch Card */}
              <div className={`p-5 rounded-xl space-y-3 md:col-span-2 border ${
                mobileConfig.mobileThemeEnabled
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-rose-50/70 border-rose-200'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                    <Smartphone className={`h-4 w-4 ${mobileConfig.mobileThemeEnabled ? 'text-emerald-600' : 'text-rose-600'}`} />
                    <span>Mobile Theme (`/m`) Production Control</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${
                      mobileConfig.mobileThemeEnabled
                        ? 'bg-emerald-200/80 text-emerald-900'
                        : 'bg-rose-200/80 text-rose-900'
                    }`}>
                      {mobileConfig.mobileThemeEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSavingMobileConfig}
                      onClick={async () => {
                        const nextState = !mobileConfig.mobileThemeEnabled;
                        try {
                          await toggleMobileTheme(nextState);
                          showFeedback(
                            'success',
                            nextState
                              ? 'Mobile Theme (/m) is now ENABLED for production visitors.'
                              : 'Mobile Theme (/m) has been DISABLED. All visitors now use the standard site.'
                          );
                        } catch (err: any) {
                          showFeedback('error', 'Failed to update Mobile Theme setting: ' + (err.message || 'Unknown error'));
                        }
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5 ${
                        mobileConfig.mobileThemeEnabled
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      <span>{mobileConfig.mobileThemeEnabled ? 'Disable Mobile Theme' : 'Enable Mobile Theme'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('mobile-builder')}
                      className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Open Mobile Builder Studio</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {mobileConfig.mobileThemeEnabled
                    ? 'The dedicated /m mobile theme is currently active. Disable it here at any time to keep all smartphone visitors on the main responsive website while you work on mobile layout updates.'
                    : 'The dedicated /m mobile theme is currently DISABLED for production. Smartphone visitors will stay on the standard site and any /m links automatically route back to the main site while you edit in the Mobile Builder Studio.'}
                </p>
              </div>

              {/* Foodie Portal Manager Card */}
              <div className="p-5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-3 md:col-span-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-2 font-bold text-sm text-rose-900">
                    <Sparkles className="h-4 w-4 text-rose-600" />
                    <span>Foodie Portal Feature &amp; Beta Manager</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('foodie-portal')}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Open Foodie Portal Manager</span>
                  </button>
                </div>
                <p className="text-xs text-rose-800 leading-relaxed">
                  Toggle individual Foodie Portal features on or off in real time — including the Classified Ads Marketplace tab/navigation link, 3D Collector Trading Cards vault &amp; truck check-in buttons, Loyalty &amp; Badges, Catering RFPs, and Live Messenger while beta testing.
                </p>
              </div>

              {/* Navigation CMS Card */}
              <div className="p-5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-3 md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-sm text-indigo-900">
                    <Edit2 className="h-4 w-4 text-indigo-600" />
                    <span>Navigation Bar CMS & Default Order (Site-Wide)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSidebarNavOrderModal(true)}
                      className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Set Default Sidebar Order</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNavigationCmsModal(true)}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Open Navigation CMS Editor</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs text-indigo-800 leading-relaxed">
                  Super Admins can configure top navigation links and set the default sidebar navigation order for Vendor Hub and Location Admin portals. All changes save to Firestore site-wide and update live across user sessions.
                </p>
              </div>
              <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  <span>King County Health Department Compliance</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  All active mobile food trucks in Bellevue must hold a valid Mobile Food Unit (MFU) Permit issued by Public Health — Seattle & King County. Food preparation must originate from an approved commercial commissary kitchen.
                </p>
                <div className="pt-1">
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Enforcement: Mandatory on Site Arrival
                  </span>
                </div>
              </div>

              <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                  <MapPin className="h-4 w-4 text-indigo-600" />
                  <span>City of Bellevue Fire Code & Zone Clearances</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Commercial cooking with grease-laden vapors requires a Type I hood and suppression system inspected by the Bellevue Fire Prevention Division. Minimum 10-foot setback between vehicles must be maintained at all hubs.
                </p>
                <div className="pt-1">
                  <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                    Setback: 10 ft Clearance Verified
                  </span>
                </div>
              </div>

              <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                  <Key className="h-4 w-4 text-indigo-600" />
                  <span>RBAC Security Hardening</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Firestore rules strictly validate database requests. Food truck owners are cryptographically limited to their own records. Master Site Admins have platform-wide CRUD permissions.
                </p>
                <div className="pt-1">
                  <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                    Security Rules Version: Cloud Firestore Rules v2 Active
                  </span>
                </div>
              </div>

              <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                  <Settings className="h-4 w-4 text-indigo-600" />
                  <span>Interactive RBAC Persona Simulator</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Audit role perspectives safely in this session to verify authorization barriers without having to log into multiple accounts.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => setViewAsRole(null)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      viewAsRole === null ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-800 hover:bg-purple-200'
                    }`}
                  >
                    Super Admin (Native)
                  </button>
                  <button
                    onClick={() => setViewAsRole('location_admin')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      viewAsRole === 'location_admin' ? 'bg-blue-600 text-white' : 'bg-blue-100 text-blue-800 hover:bg-blue-200'
                    }`}
                  >
                    View as Location Admin
                  </button>
                  <button
                    onClick={() => setViewAsRole('truck_owner')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      viewAsRole === 'truck_owner' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                    }`}
                  >
                    View as Truck Owner
                  </button>
                  <button
                    onClick={() => setViewAsRole('foodie')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      viewAsRole === 'foodie' ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                    }`}
                  >
                    View as Foodie
                  </button>
                </div>
              </div>

              <div className="p-5 bg-amber-50/60 border border-amber-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm text-amber-900">
                  <CreditCard className="h-4 w-4 text-amber-600" />
                  <span>Square Invoices & Sales Tax API Integrations</span>
                </div>
                <p className="text-xs text-amber-900/80 leading-relaxed">
                  Manage live or sandbox Square Access Tokens, operating location IDs, webhook signature keys, and destination-based TaxJar credentials dynamically.
                </p>
                <div className="pt-1">
                  <button
                    onClick={() => setActiveTab('integrations')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs"
                  >
                    <span>Configure Square Credentials & Locations</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Square Invoices & Financial Integrations */}
      {activeTab === 'integrations' && (
        <div className="space-y-6">
          <FinancialIntegrationsSettings />
        </div>
      )}

      {/* Tab: Catering & Dispatch Hub */}
      {activeTab === 'catering' && (
        <div className="space-y-6">
          <CateringDispatchConsole initialSelectedRequestId={selectedCateringRequestId} />
        </div>
      )}

      {/* Tab: Programmatic SEO & Search Analytics */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <AnalyticsDashboard embedded />
        </div>
      )}

      {/* Tab: Master Admin Overrides & Audit Vault */}
      {activeTab === 'overrides' && (
        <div className="space-y-6">
          <MasterAdminOverridePanel
            currentUser={currentUser}
            trucks={trucks}
            users={users}
            onDataMutated={loadPlatformData}
          />
        </div>
      )}

      {/* Tab: Telemetry Bug Tracker */}
      {activeTab === 'bugs' && (
        <div className="space-y-6">
          <AdminBugTracker />
        </div>
      )}

      {/* Tab: WA DOR Tax Diagnostic Tool */}
      {activeTab === 'tax-diagnostic' && (
        <div className="space-y-6">
          <TaxDiagnosticReportTool initialAddress="21009 59th Pl S, Kent, WA 98032" />
        </div>
      )}

      {/* Tab: Accounting Ledger & Payouts */}
      {activeTab === 'ledger' && (
        <div className="space-y-6">
          <LedgerDashboardView />
        </div>
      )}

      {/* Tab: Site Copy CMS Studio */}
      {activeTab === 'cms-studio' && (
        <div className="space-y-6">
          <SiteCopyCmsStudio />
        </div>
      )}

      {/* Tab: Dynamic Search Engine SEO CMS */}
      {activeTab === 'seo-cms' && (
        <div className="space-y-6">
          <AdminSeoCmsTab />
        </div>
      )}

      {/* Tab: Master CRM & Marketing Suite */}
      {activeTab === 'crm-marketing' && (
        <div className="space-y-6">
          <MasterCrmMarketingConsole />
        </div>
      )}

      {/* Tab: Email & SMS Gateway Settings */}
      {activeTab === 'messaging-gateway' && (
        <div className="space-y-6">
          <GatewaySettingsConsole />
        </div>
      )}

      {/* Modal: Reassign Owner */}
      {reassignTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-indigo-600" /> Reassign Food Truck Owner
              </h3>
              <button
                onClick={() => setReassignTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Transfer ownership of <strong className="text-slate-900">"{reassignTarget.name}"</strong> to another registered user account. The selected user will immediately gain single-tenant management rights in their Owner Portal.
            </p>

            <form onSubmit={handleReassignOwner} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select New Owner
                </label>
                <select
                  value={newOwnerUid}
                  onChange={(e) => setNewOwnerUid(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select registered user...</option>
                  {users.map(u => (
                    <option key={u.uid} value={u.uid}>
                      {u.name} ({u.email}) - {u.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReassignTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reassigning || !newOwnerUid}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {reassigning && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Reassignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Food Truck (Super Admin) */}
      {showCreateTruckModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Truck className="h-5 w-5 text-indigo-600" /> Register Food Truck (Super Admin)
              </h3>
              <button
                onClick={() => setShowCreateTruckModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTruck} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Food Truck Name *
                </label>
                <input
                  type="text"
                  value={newTruckName}
                  onChange={(e) => setNewTruckName(e.target.value)}
                  placeholder="e.g. Gourmet Mini Sliders & Frites"
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cuisine Specialty *
                </label>
                <input
                  type="text"
                  value={newTruckCuisine}
                  onChange={(e) => setNewTruckCuisine(e.target.value)}
                  placeholder="e.g. Artisan Sliders, French Fries, Pacific Northwest"
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Owner (Single Tenant)
                </label>
                <select
                  value={newTruckOwnerId}
                  onChange={(e) => setNewTruckOwnerId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Current User ({currentUser?.email})</option>
                  {users.map(u => (
                    <option key={u.uid} value={u.uid}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  value={newTruckDescription}
                  onChange={(e) => setNewTruckDescription(e.target.value)}
                  rows={2}
                  placeholder="Short description of the truck and concept..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateTruckModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTruck}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {creatingTruck && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  Create Food Truck
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Truck Confirmation */}
      {truckToDelete && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="w-12 h-12 bg-rose-50 border border-rose-100 rounded-full flex items-center justify-center text-rose-600 mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>
            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">Delete Food Truck</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to permanently delete <strong className="text-slate-900">"{truckToDelete.name}"</strong>? This will remove the truck from the public directory.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setTruckToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteTruck}
                disabled={deletingTruck}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {deletingTruck && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                Yes, Delete Truck
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Truck QR Code Studio Modal */}
      {qrStudioTruck && (
        <TruckQrCodeStudioModal
          truck={qrStudioTruck}
          isOpen={!!qrStudioTruck}
          onClose={() => setQrStudioTruck(null)}
          onSaved={() => {
            setActionFeedback({ type: 'success', message: `QR Code configuration for ${qrStudioTruck.name} saved to Firestore!` });
          }}
        />
      )}

      {/* Navigation CMS Modal */}
      {showNavigationCmsModal && (
        <NavigationCmsModal
          isOpen={showNavigationCmsModal}
          onClose={() => setShowNavigationCmsModal(false)}
        />
      )}

      {/* Site-Wide Sidebar Default Nav Order Modal */}
      {showSidebarNavOrderModal && (
        <SidebarNavOrderModal
          isOpen={showSidebarNavOrderModal}
          onClose={() => setShowSidebarNavOrderModal(false)}
        />
      )}

      {/* Floating Speed Dial Quick Actions Menu */}
      <AdminQuickActionsFloatingMenu 
        onNavigateTab={(tabId) => setActiveTab(tabId as any)}
        onOpenCreateTruckModal={() => setShowCreateTruckModal(true)}
      />
      </div>
      </div>
    </NavScalingProvider>
  );
}
