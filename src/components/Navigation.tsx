import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  MapPin, 
  Truck, 
  Building, 
  MessageSquare, 
  Calendar, 
  Settings, 
  X, 
  ShieldCheck, 
  UserCheck, 
  Bell, 
  Heart, 
  Sparkles, 
  LogIn, 
  LogOut, 
  User, 
  Eye, 
  ChevronDown, 
  Check,
  Grid,
  Store,
  Edit3,
  Radio,
  UtensilsCrossed,
  QrCode,
  Tag,
  Smartphone
} from 'lucide-react';
import { useAuth } from '../firebase';
import { useFavorites } from '../hooks/useFavorites';
import { MySubscriptionsModal } from './trucks/MySubscriptionsModal';
import { NavigationCmsModal } from './admin/NavigationCmsModal';
import { ThemeToggle } from './common/ThemeToggle';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { UserRole } from '../types';
import { NotificationBell } from './notifications/NotificationBell';
import { cmsService, NavigationCmsConfig, DEFAULT_NAVIGATION_CMS, DEFAULT_NAV_ITEMS } from '../services/cmsService';
import { useFoodiePortalSettings } from '../services/foodiePortalSettingsService';
import { useCmsEditMode } from '../context/CmsEditModeContext';
import { useTheme } from '../context/ThemeContext';

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

// Icon mapping dictionary
const ICON_MAP: Record<string, any> = {
  MapPin,
  Truck,
  Building,
  Calendar,
  MessageSquare,
  Store,
  Radio,
  Sparkles,
  UtensilsCrossed,
  Tag,
};

export function Navigation() {
  const location = useLocation();
  const { currentUser, role, isSuperAdmin, isLocationAdmin, isRealSuperAdmin, viewAsRole, setViewAsRole, logout } = useAuth();
  const { favoritesCount } = useFavorites();
  const { isCmsEditModeActive, toggleCmsEditMode } = useCmsEditMode();
  const { designVariant, toggleDesignVariant } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showMySubsModal, setShowMySubsModal] = useState(false);
  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);
  const [showAdminToolsDropdown, setShowAdminToolsDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showCmsModal, setShowCmsModal] = useState(false);

  // Real-time Navigation CMS config & Foodie Portal feature toggles
  const [cmsConfig, setCmsConfig] = useState<NavigationCmsConfig>(DEFAULT_NAVIGATION_CMS);
  const { config: foodiePortalConfig } = useFoodiePortalSettings();

  useEffect(() => {
    const unsubscribe = cmsService.subscribeToNavigationCms((config) => {
      setCmsConfig(config);
    });
    return () => unsubscribe();
  }, []);

  // Filter visible items in order and respect both Navigation CMS visibility AND Foodie Portal Classifieds toggle
  const showClassifiedsInNav = foodiePortalConfig.classifiedsTopNavLinkEnabled === true;
  const rawNavList = cmsConfig.navItems || DEFAULT_NAV_ITEMS;
  const hasExplicitClassifiedsItem = rawNavList.some(
    (item) => item.href === '/classifieds' || item.id === 'classifieds'
  );
  const baseNavItems = rawNavList.filter((item) => {
    if (item.visible === false) return false;
    if ((item.href === '/classifieds' || item.id === 'classifieds') && !showClassifiedsInNav) {
      return false;
    }
    return true;
  });
  const activeNavItems =
    showClassifiedsInNav && !hasExplicitClassifiedsItem
      ? [
          ...baseNavItems,
          { id: 'classifieds', href: '/classifieds', label: 'Classifieds', shortLabel: 'Classifieds', icon: 'Tag', visible: true },
        ]
      : baseNavItems;

  // Mobile bottom tab bar takes up to 6 visible items
  const mobileBottomTabs = activeNavItems.slice(0, 6);

  const handleSignOut = async () => {
    try {
      await logout();
      setShowUserDropdown(false);
    } catch (err) {
      console.error('Failed to log out:', err);
    }
  };

  const compactDisplayName =
    currentUser?.displayName?.trim().split(/\s+/)[0] ||
    currentUser?.email?.split('@')[0] ||
    'Account';

  return (
    <>
      {/* =================================================================== */}
      {/* STICKY HORIZONTAL TOP HEADER BAR (DESKTOP & MOBILE)                 */}
      {/* =================================================================== */}
      <nav className="fixed top-0 left-0 right-0 z-50 w-full max-w-[100vw] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-xs transition-colors print:hidden">
        {isRealSuperAdmin && viewAsRole && (
          <div className="bg-amber-500 text-slate-950 text-xs font-bold py-1 px-4 flex items-center justify-between">
            <div className="flex items-center gap-2 truncate">
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Auditing Role View: <span className="capitalize underline">{viewAsRole.replace('_', ' ')}</span>
              </span>
            </div>
            <button
              onClick={() => setViewAsRole(null)}
              className="px-2.5 py-0.5 bg-slate-950 text-white rounded-full font-bold text-[10px] uppercase cursor-pointer shrink-0 ml-2"
            >
              Exit Audit Mode
            </button>
          </div>
        )}

        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-4 lg:px-4 xl:px-6">
          <div className="flex items-center justify-between gap-1.5 lg:gap-2 xl:gap-3 h-14 sm:h-15 min-w-0">
            {/* Left: Brand Logo & Title */}
            <Link to="/" className="flex items-center gap-2 min-w-0 flex-1 lg:flex-none lg:shrink-0 group focus:outline-none">
              <div className="w-9 h-9 rounded-full bg-stone-950 dark:bg-amber-400 text-amber-400 dark:text-stone-950 flex items-center justify-center shadow-sm shrink-0 group-hover:bg-stone-800 dark:group-hover:bg-amber-300 transition-colors">
                <Truck className="w-4 h-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="font-black text-[clamp(0.8rem,3.4vw,0.95rem)] lg:text-[13px] xl:text-sm text-stone-950 dark:text-white tracking-tight whitespace-nowrap truncate">
                  {cmsConfig.brandTitle || 'Community Food Trucks'}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700/80 dark:text-amber-400/80 whitespace-nowrap truncate">
                  {cmsConfig.brandSubtitle || 'CATERING & EVENTS'}
                </div>
              </div>
            </Link>

            {/* Center: Desktop Primary Navigation Pills */}
            <div className="hidden lg:flex items-center justify-center gap-0.5 xl:gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar py-1">
              {activeNavItems.map((item) => {
                const IconComponent = ICON_MAP[item.icon] || MapPin;
                const isActive = item.href === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.id}
                    to={item.href}
                    className={cn(
                      'px-2.5 xl:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0',
                      isActive
                        ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-xs'
                        : 'text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 hover:text-stone-950 dark:hover:text-white'
                    )}
                  >
                    <IconComponent className={cn('w-3.5 h-3.5 shrink-0', isActive ? 'text-amber-400 dark:text-stone-950' : 'text-stone-500 dark:text-slate-400')} />
                    <span className="xl:hidden">{item.shortLabel || item.label}</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            {/* Right: Desktop Admin Tools, Theme, Notifications & Profile */}
            <div className="hidden lg:flex items-center gap-1 xl:gap-1.5 shrink-0">
              {/* Direct Portal Quick Icons */}
              {(currentUser || isSuperAdmin) && (
                <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  {isSuperAdmin && (
                    <Link
                      to="/admin"
                      className={cn(
                        'p-1.5 rounded-full transition-colors',
                        location.pathname.startsWith('/admin') && !location.pathname.startsWith('/admin/locations')
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      )}
                      title="Master Admin Portal"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {(isLocationAdmin || isSuperAdmin) && (
                    <Link
                      to="/admin/locations"
                      className={cn(
                        'p-1.5 rounded-full transition-colors',
                        location.pathname.startsWith('/admin/locations') || location.pathname.startsWith('/portal/location-manager')
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      )}
                      title="Host Spot Portal"
                    >
                      <Building className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {(role === 'truck_owner' || isSuperAdmin) && (
                    <Link
                      to="/portal"
                      className={cn(
                        'p-1.5 rounded-full transition-colors',
                        location.pathname === '/portal' || (location.pathname.startsWith('/portal') && !location.pathname.startsWith('/portal/location-manager'))
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      )}
                      title="Truck Owner Portal"
                    >
                      <Truck className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {currentUser && (
                    <Link
                      to="/dashboard/foodie"
                      className={cn(
                        'p-1.5 rounded-full transition-colors',
                        location.pathname.startsWith('/dashboard/foodie') || location.pathname.startsWith('/profile')
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      )}
                      title="Foodie Profile Hub"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              )}

              <ThemeToggle className="p-1.5! rounded-full!" />
              {currentUser && <NotificationBell />}

              {/* User Account Dropdown or Sign In */}
              {!currentUser ? (
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </Link>
              ) : (
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowUserDropdown(!showUserDropdown);
                      setShowAdminToolsDropdown(false);
                      setShowRoleSwitcher(false);
                    }}
                    className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 transition-all cursor-pointer max-w-[115px] xl:max-w-[145px]"
                    aria-label="User profile menu"
                    title={currentUser.displayName || currentUser.email || 'My Account'}
                  >
                    <div className="w-6 h-6 rounded-full bg-violet-600 text-white flex items-center justify-center text-[11px] font-black shrink-0">
                      {currentUser.displayName ? currentUser.displayName.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5" />}
                    </div>
                    <span className="text-[11px] xl:text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                      {compactDisplayName}
                    </span>
                    <ChevronDown className={cn('w-3 h-3 text-slate-400 transition-transform shrink-0', showUserDropdown && 'rotate-180')} />
                  </button>

                  {showUserDropdown && (
                    <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 py-2 z-50 text-xs">
                      <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {currentUser.displayName || 'Account Member'}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {currentUser.email}
                        </div>
                      </div>

                      <Link
                        to="/dashboard/foodie"
                        onClick={() => setShowUserDropdown(false)}
                        className="flex items-center gap-2 px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                        <span>My Foodie Hub</span>
                      </Link>

                      <Link
                        to="/favorites"
                        onClick={() => setShowUserDropdown(false)}
                        className="flex items-center justify-between px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                      >
                        <span className="flex items-center gap-2">
                          <Heart className="w-3.5 h-3.5 text-rose-500" />
                          <span>Saved Favorites</span>
                        </span>
                        {favoritesCount > 0 && (
                          <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">{favoritesCount}</span>
                        )}
                      </Link>

                      <button
                        onClick={() => {
                          setShowUserDropdown(false);
                          setShowMySubsModal(true);
                        }}
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-left cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5 text-amber-500" />
                        <span>Email Alerts</span>
                      </button>

                      {(role === 'truck_owner' || isSuperAdmin) && (
                        <>
                          <Link
                            to="/owner/qr-studio"
                            onClick={() => setShowUserDropdown(false)}
                            className="flex items-center gap-2 px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                          >
                            <QrCode className="w-3.5 h-3.5 text-indigo-500" />
                            <span>QR Codes &amp; Signage</span>
                          </Link>
                          <Link
                            to="/owner/label-studio"
                            onClick={() => setShowUserDropdown(false)}
                            className="flex items-center gap-2 px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                          >
                            <Tag className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Kitchen Label Studio</span>
                          </Link>
                        </>
                      )}

                      <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                        <button
                          onClick={handleSignOut}
                          className="w-full flex items-center gap-2 px-3.5 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-bold text-left cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Super Admin CMS & Builder Condensed Single-Line Pill */}
              {isSuperAdmin && (
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowAdminToolsDropdown(!showAdminToolsDropdown);
                      setShowRoleSwitcher(false);
                      setShowUserDropdown(false);
                    }}
                    className={cn(
                      'px-2 py-1.5 text-[11px] font-bold rounded-full border flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap',
                      isCmsEditModeActive
                        ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                        : 'border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    )}
                    title="Super Admin CMS & Builder Tools"
                  >
                    <Settings className="w-3.5 h-3.5 shrink-0" />
                    <span>Tools{isCmsEditModeActive ? ' • ON' : ''}</span>
                    <ChevronDown
                      className={cn(
                        'w-3 h-3 transition-transform shrink-0',
                        isCmsEditModeActive ? 'text-slate-950' : 'text-amber-600 dark:text-amber-400',
                        showAdminToolsDropdown && 'rotate-180'
                      )}
                    />
                  </button>

                  {showAdminToolsDropdown && (
                    <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 py-1.5 z-50 text-xs">
                      <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        Super Admin Functions
                      </div>

                      <button
                        onClick={() => {
                          toggleCmsEditMode();
                          setShowAdminToolsDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2.5 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Edit3 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>CMS Edit Mode</span>
                        </span>
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-black uppercase',
                            isCmsEditModeActive
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {isCmsEditModeActive ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        onClick={() => {
                          setShowAdminToolsDropdown(false);
                          setShowCmsModal(true);
                        }}
                        className="w-full text-left px-3 py-2.5 flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold transition-colors cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span>Re-Order &amp; Edit Nav Tabs</span>
                      </button>

                      <Link
                        to="/admin?tab=foodie-portal"
                        onClick={() => setShowAdminToolsDropdown(false)}
                        className="w-full text-left px-3 py-2.5 flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span>Foodie Portal Manager</span>
                      </Link>

                      <Link
                        to="/admin?tab=mobile-builder"
                        onClick={() => setShowAdminToolsDropdown(false)}
                        className="w-full text-left px-3 py-2.5 flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold transition-colors"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>/m Builder</span>
                      </Link>

                      <button
                        onClick={() => {
                          toggleDesignVariant();
                          setShowAdminToolsDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2.5 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold transition-colors cursor-pointer border-t border-slate-100 dark:border-slate-800"
                      >
                        <span className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span>Location Theme</span>
                        </span>
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-black uppercase',
                            designVariant === 'variation5'
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {designVariant === 'variation5' ? 'Variation 5' : 'Original'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Super Admin RBAC Audit Switcher Single-Line Pill */}
              {currentUser && isRealSuperAdmin && (
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowRoleSwitcher(!showRoleSwitcher);
                      setShowAdminToolsDropdown(false);
                      setShowUserDropdown(false);
                    }}
                    className="px-2 py-1.5 text-[11px] font-bold rounded-full border border-violet-200 dark:border-violet-800 bg-violet-50/80 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                    title="Super Admin RBAC Switcher"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>Audit</span>
                    <ChevronDown className={cn('w-3 h-3 text-violet-500 transition-transform shrink-0', showRoleSwitcher && 'rotate-180')} />
                  </button>

                  {showRoleSwitcher && (
                    <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 py-1.5 z-50 text-xs">
                      {[
                        { targetRole: null, label: 'Super Admin (Native)', icon: ShieldCheck },
                        { targetRole: 'truck_owner' as UserRole, label: 'Food Truck Owner', icon: Truck },
                        { targetRole: 'location_admin' as UserRole, label: 'Location Admin', icon: Building },
                        { targetRole: 'foodie' as UserRole, label: 'Foodie Consumer', icon: UserCheck },
                      ].map((item) => {
                        const isSelected = viewAsRole === item.targetRole;
                        const IconComponent = item.icon;
                        return (
                          <button
                            key={item.label}
                            onClick={() => {
                              setViewAsRole(item.targetRole);
                              setShowRoleSwitcher(false);
                            }}
                            className={cn(
                              'w-full text-left px-3 py-2 flex items-center justify-between transition-colors cursor-pointer',
                              isSelected
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                            )}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <IconComponent className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Right Controls (< 1024px) */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              {!currentUser && (
                <Link
                  to="/login"
                  className="min-h-[40px] px-3 py-2 rounded-full bg-stone-950 dark:bg-amber-400 text-white dark:text-stone-950 text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </Link>
              )}
              <ThemeToggle />
              {currentUser && <NotificationBell />}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-900 dark:text-amber-400 bg-stone-100 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 transition-colors shrink-0 cursor-pointer"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Grid className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>
      </nav>
      <div
        aria-hidden="true"
        className={cn(
          'w-full shrink-0 print:hidden',
          isRealSuperAdmin && viewAsRole ? 'h-[80px] sm:h-[84px]' : 'h-14 sm:h-15'
        )}
      />

      {/* =================================================================== */}
      {/* MOBILE-OPTIMIZED PERSISTENT BOTTOM TAB BAR (< 1024px)               */}
      {/* Hidden on /admin* where AdminMobileBottomNav renders its own bar    */}
      {/* =================================================================== */}
      {!location.pathname.startsWith('/admin') && (
      <div className="fixed bottom-0 left-0 right-0 w-full max-w-[100vw] overflow-x-hidden z-50 lg:hidden bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-stone-200 dark:border-slate-800 shadow-2xl print:hidden px-1 py-1 pb-safe">
        <div
          className="grid sm:flex sm:items-center sm:justify-around max-w-md mx-auto w-full"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, mobileBottomTabs.length)}, minmax(0, 1fr))` }}
        >
          {mobileBottomTabs.map((tab) => {
            const IconComponent = ICON_MAP[tab.icon] || MapPin;
            const isActive = tab.href === '/' 
              ? location.pathname === '/' 
              : location.pathname.startsWith(tab.href);

            return (
              <Link
                key={tab.id}
                to={tab.href}
                className={cn(
                  'min-w-0 min-h-[48px] flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all relative',
                  isActive
                    ? 'text-stone-950 dark:text-amber-400 font-black'
                    : 'text-stone-500 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
                )}
              >
                {isActive && (
                  <span className="absolute top-0 w-8 h-0.5 bg-amber-500 dark:bg-amber-400 rounded-full" />
                )}
                <IconComponent className={cn("h-5 w-5 shrink-0", isActive ? "text-amber-600 dark:text-amber-400" : "text-stone-500 dark:text-slate-400")} />
                <span className="w-full text-center text-[11px] leading-tight font-bold tracking-tight mt-0.5 truncate px-0.5">
                  {tab.shortLabel || tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      )}

      {/* MOBILE DROPDOWN MENU */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden bg-slate-950/60 backdrop-blur-xs animate-in fade-in" onClick={() => setMobileMenuOpen(false)}>
          <div 
            className="absolute top-15 right-4 left-4 sm:left-auto sm:w-72 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 py-2 shadow-2xl text-xs animate-in fade-in zoom-in-95 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {currentUser ? (
              <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  {currentUser.displayName || 'Foodie Member'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {currentUser.email}
                </div>
              </div>
            ) : (
              <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">
                  Welcome, Guest
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Sign in to save favorites &amp; orders
                </div>
              </div>
            )}

            <div className="p-1.5 space-y-0.5">
              {currentUser && (
                <>
                  <Link
                    to="/dashboard/foodie"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>My Profile &amp; Foodie Hub</span>
                  </Link>

                  <Link
                    to="/favorites"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-xl text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <Heart className="w-4 h-4 text-rose-500" />
                      <span>Favorites</span>
                    </div>
                    {favoritesCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-stone-950 dark:bg-amber-400 text-white dark:text-stone-950">
                        {favoritesCount}
                      </span>
                    )}
                  </Link>
                </>
              )}

              {Boolean(currentUser && isSuperAdmin) && (
                <button
                  onClick={() => {
                    toggleCmsEditMode();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Edit3 className="w-4 h-4 text-amber-500" />
                    <span>CMS Edit Mode: {isCmsEditModeActive ? 'ON' : 'OFF'}</span>
                  </div>
                </button>
              )}

              {Boolean(currentUser && isSuperAdmin) && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowCmsModal(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors text-left cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-indigo-500" />
                  <span>Re-Order &amp; Edit Nav CMS</span>
                </button>
              )}

              {Boolean(currentUser && isSuperAdmin) && (
                <>
                  <Link
                    to="/admin?tab=foodie-portal"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-rose-500" />
                    <span>Foodie Portal Manager</span>
                  </Link>
                  <Link
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 text-indigo-500" />
                    <span>Master Admin Portal</span>
                  </Link>
                </>
              )}

              {Boolean(currentUser && (isLocationAdmin || isSuperAdmin)) && (
                <Link
                  to="/admin/locations"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                >
                  <Building className="w-4 h-4 text-emerald-500" />
                  <span>Host Spot Portal</span>
                </Link>
              )}

              {Boolean(currentUser && (role === 'truck_owner' || isSuperAdmin)) && (
                <>
                  <Link
                    to="/portal"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                  >
                    <Truck className="w-4 h-4 text-indigo-500" />
                    <span>Truck Owner Portal</span>
                  </Link>
                  <Link
                    to="/owner/qr-studio"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-1.5 pl-5 rounded-xl text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5 text-indigo-500" />
                    <span>QR Codes &amp; Signage</span>
                  </Link>
                  <Link
                    to="/owner/label-studio"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-1.5 pl-5 rounded-xl text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors"
                  >
                    <Tag className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Kitchen Label Studio</span>
                  </Link>
                </>
              )}

              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowMySubsModal(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors text-left cursor-pointer"
              >
                <Bell className="w-4 h-4 text-amber-500" />
                <span>Email Subscriptions &amp; Alerts</span>
              </button>
            </div>

            <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 p-1.5">
              {currentUser ? (
                <button
                  onClick={() => {
                    handleSignOut();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-bold transition-colors text-left cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In / Register</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Subscriptions Modal */}
      {showMySubsModal && (
        <MySubscriptionsModal
          initialEmail={currentUser?.email || undefined}
          onClose={() => setShowMySubsModal(false)}
        />
      )}

      {/* Navigation CMS Quick Edit Modal for Super Admins */}
      {showCmsModal && (
        <NavigationCmsModal
          isOpen={showCmsModal}
          onClose={() => setShowCmsModal(false)}
        />
      )}
    </>
  );
}

export default Navigation;
