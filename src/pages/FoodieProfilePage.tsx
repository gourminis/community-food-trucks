import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Heart,
  MessageSquare,
  UtensilsCrossed,
  Star,
  Trophy,
  Settings,
  Bell,
  X,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  BellRing,
  Layers,
  Tag,
  Sliders,
  Megaphone,
  LogOut,
  Plus
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, useAuth } from '../firebase';
import { FoodieProfile, FoodiePortalCounts } from '../components/foodie/FoodieProfile';
import { FoodieClassifiedsManager } from '../components/foodie/FoodieClassifiedsManager';
import { MessengerDashboard } from '../components/messaging/MessengerDashboard';
import { messagingService } from '../services/messagingService';
import { useFoodiePortalSettings } from '../services/foodiePortalSettingsService';
import { useFavorites } from '../hooks/useFavorites';
import { useTrucks } from '../hooks/useFirestore';
import { isQuotaExhausted, isQuotaError, markQuotaExhausted } from '../services/quotaFallbackService';

export type FoodieDashboardSection =
  | 'favorites'
  | 'classifieds'
  | 'cards'
  | 'messenger'
  | 'catering'
  | 'reviews'
  | 'loyalty'
  | 'account'
  | 'preferences';

export interface RealtimeMessageAlert {
  id: string;
  senderName: string;
  senderTruckName: string;
  senderAvatar?: string;
  text: string;
  conversationId: string;
  createdAt: number;
}

export function FoodieProfilePage() {
  const { currentUser, userProfile, isSuperAdmin, logout } = useAuth();
  const { config: portalSettings, updateSettings: updatePortalSettings, saving: savingPortalSettings } = useFoodiePortalSettings();
  const { favoritesCount } = useFavorites();
  const { data: trucks } = useTrucks();

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = (searchParams.get('tab') || searchParams.get('section')) as FoodieDashboardSection | null;
  const validTabs: FoodieDashboardSection[] = [
    'catering',
    'favorites',
    'messenger',
    'reviews',
    'preferences',
    'account',
    'classifieds',
    'cards',
    'loyalty'
  ];

  const [activeSection, setActiveSection] = useState<FoodieDashboardSection>(
    urlTab && validTabs.includes(urlTab) ? urlTab : 'catering'
  );

  useEffect(() => {
    const tab = (searchParams.get('tab') || searchParams.get('section')) as FoodieDashboardSection | null;
    if (tab && validTabs.includes(tab) && tab !== activeSection) {
      setActiveSection(tab);
    }
  }, [searchParams]);

  const handleSectionChange = (section: FoodieDashboardSection) => {
    setActiveSection(section);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('section');
        next.set('tab', section);
        return next;
      },
      { replace: true }
    );
  };

  // Compact Super Admin popover state
  const [adminPopoverOpen, setAdminPopoverOpen] = useState(false);
  const adminPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!adminPopoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (adminPopoverRef.current && !adminPopoverRef.current.contains(e.target as Node)) {
        setAdminPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [adminPopoverOpen]);

  // Live counts synced from FoodieProfile so tab badges stay accurate without duplicate cards
  const [portalCounts, setPortalCounts] = useState<FoodiePortalCounts>({
    favorites: favoritesCount,
    catering: 0,
    reviews: 0,
    alerts: 0,
    cards: 0,
    loyaltyLevel: 1
  });

  // Real-time message notification listener state
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [latestMessageAlert, setLatestMessageAlert] = useState<RealtimeMessageAlert | null>(null);
  const [showAlertBanner, setShowAlertBanner] = useState<boolean>(true);

  const initialLoadRef = useRef<boolean>(true);
  const knownMessageIdsRef = useRef<Set<string>>(new Set());

  const displayName = currentUser?.displayName || userProfile?.name || 'Community Member';
  const email = currentUser?.email || userProfile?.email || '';
  const photoURL = currentUser?.photoURL || userProfile?.photoURL;

  // Passive incoming message listener guarded against Firestore quota exhaustion
  useEffect(() => {
    if (!currentUser?.uid || isQuotaExhausted()) {
      setUnreadCount(0);
      setLatestMessageAlert(null);
      return;
    }

    const userId = currentUser.uid;
    const q1 = query(collection(db, 'direct_messages'), where('recipientId', '==', userId));

    const unsubscribe = onSnapshot(
      q1,
      (snapshot) => {
        let unread = 0;
        let newestAlertCandidate: RealtimeMessageAlert | null = null;

        snapshot.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const msgId = docSnap.id;
          const isFromOwner = data.senderId !== userId;
          const isUnread = !data.readAt;

          if (isFromOwner && isUnread) {
            unread++;
          }

          if (isFromOwner && !knownMessageIdsRef.current.has(msgId)) {
            if (!initialLoadRef.current) {
              const timeMs = data.createdAt?.seconds ? data.createdAt.seconds * 1000 : Date.now();
              newestAlertCandidate = {
                id: msgId,
                senderName: data.senderName || 'Food Truck Owner',
                senderTruckName: data.senderTruckName || data.senderName || 'Food Truck Vendor',
                senderAvatar: data.senderAvatar || '',
                text: data.text || 'New message received',
                conversationId: data.conversationId || '',
                createdAt: timeMs
              };
            }
          }

          knownMessageIdsRef.current.add(msgId);
        });

        setUnreadCount(unread);
        initialLoadRef.current = false;

        if (newestAlertCandidate) {
          setLatestMessageAlert(newestAlertCandidate);
          setShowAlertBanner(true);
        }
      },
      (error) => {
        if (isQuotaError(error)) {
          markQuotaExhausted();
        }
        console.warn('[FoodieProfilePage] Passive message listener notice:', error);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser?.uid || isQuotaExhausted()) return;

    const ids = [currentUser.uid, currentUser.email].filter(Boolean) as string[];
    const unsubConvs = messagingService.subscribeToConversations(ids, (convs) => {
      const unreadConvs = convs.filter((c) => c.unreadCount && c.unreadCount > 0);
      if (unreadConvs.length > 0 && unreadCount === 0) {
        setUnreadCount(unreadConvs.reduce((acc, c) => acc + (c.unreadCount || 0), 0));
      }
    });

    return () => {
      unsubConvs();
    };
  }, [currentUser?.uid, currentUser?.email]);

  const allNavItems = useMemo(
    () => [
      {
        id: 'catering' as FoodieDashboardSection,
        label: 'Catering & RFPs',
        shortLabel: 'Catering',
        icon: UtensilsCrossed,
        count: portalCounts.catering,
        enabled: portalSettings.cateringTabEnabled
      },
      {
        id: 'favorites' as FoodieDashboardSection,
        label: 'Saved Trucks',
        shortLabel: 'Saved',
        icon: Heart,
        count: favoritesCount,
        enabled: portalSettings.favoritesTabEnabled
      },
      {
        id: 'messenger' as FoodieDashboardSection,
        label: 'Messages',
        shortLabel: 'Messages',
        icon: MessageSquare,
        count: unreadCount > 0 ? unreadCount : undefined,
        highlightCount: unreadCount > 0,
        enabled: portalSettings.messengerTabEnabled
      },
      {
        id: 'reviews' as FoodieDashboardSection,
        label: 'Reviews',
        shortLabel: 'Reviews',
        icon: Star,
        count: portalCounts.reviews,
        enabled: portalSettings.reviewsTabEnabled
      },
      {
        id: 'preferences' as FoodieDashboardSection,
        label: 'Alerts & Perks',
        shortLabel: 'Alerts',
        icon: Bell,
        count: portalCounts.alerts > 0 ? portalCounts.alerts : undefined,
        enabled: portalSettings.alertsPerksTabEnabled
      },
      {
        id: 'classifieds' as FoodieDashboardSection,
        label: 'Classifieds',
        shortLabel: 'Classifieds',
        icon: Tag,
        enabled: portalSettings.classifiedsPortalTabEnabled
      },
      {
        id: 'cards' as FoodieDashboardSection,
        label: 'Trading Cards',
        shortLabel: 'Cards',
        icon: Layers,
        count: portalCounts.cards > 0 ? portalCounts.cards : undefined,
        enabled: portalSettings.tradingCardsPortalTabEnabled
      },
      {
        id: 'loyalty' as FoodieDashboardSection,
        label: 'Loyalty',
        shortLabel: 'Loyalty',
        icon: Trophy,
        enabled: portalSettings.loyaltyTabEnabled
      },
      {
        id: 'account' as FoodieDashboardSection,
        label: 'Account',
        shortLabel: 'Account',
        icon: Settings,
        enabled: portalSettings.accountSettingsTabEnabled
      }
    ],
    [portalSettings, unreadCount, favoritesCount, portalCounts]
  );

  const navItems = useMemo(() => {
    const canBypass = Boolean(isSuperAdmin && portalSettings.superAdminBypassDisabledFeatures);
    const filtered = allNavItems.filter((item) => item.enabled || canBypass);
    return filtered.length > 0 ? filtered : [allNavItems[0]];
  }, [allNavItems, isSuperAdmin, portalSettings.superAdminBypassDisabledFeatures]);

  useEffect(() => {
    const isCurrentVisible = navItems.some((i) => i.id === activeSection);
    if (!isCurrentVisible && navItems.length > 0) {
      handleSectionChange(navItems[0].id);
    }
  }, [navItems, activeSection]);

  const handleSignOut = async () => {
    try {
      await logout();
    } catch (err) {
      console.error('Failed to sign out:', err);
    }
  };

  return (
    <>
      <Helmet>
        <title>Foodie Portal | Community Food Trucks</title>
        <meta
          name="description"
          content="Manage catering requests and vendor quotes, saved food trucks, direct owner messages, arrival alerts, and account preferences."
        />
      </Helmet>

      <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-4 space-y-3">
        {/* Optional Beta Announcement Strip */}
        {portalSettings.showBetaAnnouncementBanner && portalSettings.betaAnnouncementText && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-stone-900 dark:text-amber-200 rounded-xl px-3.5 py-2 flex items-center gap-2.5 text-xs font-semibold">
            <Megaphone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">{portalSettings.betaAnnouncementText}</span>
          </div>
        )}

        {/* Compact Incoming Message Toast */}
        {latestMessageAlert && showAlertBanner && activeSection !== 'messenger' && (
          <div className="bg-stone-950 text-white rounded-xl px-3.5 py-2.5 border border-amber-500/40 shadow-sm flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="p-1.5 rounded-lg bg-amber-400/15 text-amber-400 shrink-0">
                <BellRing className="w-3.5 h-3.5" />
              </span>
              <p className="truncate">
                <span className="font-bold text-amber-300">{latestMessageAlert.senderTruckName}:</span>{' '}
                <span className="text-stone-200">"{latestMessageAlert.text}"</span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  handleSectionChange('messenger');
                  setShowAlertBanner(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>Reply</span>
                <ChevronRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setShowAlertBanner(false)}
                className="p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                aria-label="Dismiss message alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Unified Single-Screen Header & Navigation Bar */}
        <header className="bg-white dark:bg-slate-900 rounded-2xl border border-stone-200/90 dark:border-slate-800 shadow-2xs px-3.5 sm:px-5 pt-3 pb-2 space-y-2.5">
          {/* Top Identity & Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-stone-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-stone-950 dark:bg-amber-400 text-amber-400 dark:text-stone-950 flex items-center justify-center font-black text-sm shrink-0">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-base font-black text-stone-950 dark:text-white tracking-tight truncate max-w-[200px] sm:max-w-xs">
                    {displayName}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20">
                    <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    <span>Foodie Portal</span>
                  </span>
                </div>
                {email && (
                  <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                    {email}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-auto">
              {/* Discreet Super Admin Controls Popover */}
              {isSuperAdmin && (
                <div className="relative" ref={adminPopoverRef}>
                  <button
                    type="button"
                    onClick={() => setAdminPopoverOpen((prev) => !prev)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-700 dark:text-amber-300 border border-stone-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Super Admin Foodie Portal Feature Controls"
                  >
                    <Sliders className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span className="hidden sm:inline">Portal Controls</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${adminPopoverOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {adminPopoverOpen && (
                    <div className="absolute right-0 mt-2 w-72 bg-stone-950 text-white rounded-2xl p-3.5 border border-stone-800 shadow-2xl z-40 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-stone-800">
                        <span className="font-black text-amber-400 uppercase tracking-wider text-[10px]">
                          Super Admin Feature Flags
                        </span>
                        <button
                          type="button"
                          onClick={() => setAdminPopoverOpen(false)}
                          className="text-stone-400 hover:text-white p-1 rounded-lg cursor-pointer"
                          aria-label="Close portal controls"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <button
                          type="button"
                          disabled={savingPortalSettings}
                          onClick={() =>
                            updatePortalSettings(
                              { classifiedsPortalTabEnabled: !portalSettings.classifiedsPortalTabEnabled },
                              currentUser?.email || 'admin'
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 flex items-center justify-between font-semibold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Tag className="w-3.5 h-3.5 text-stone-400" />
                            <span>Classified Ads Tab</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              portalSettings.classifiedsPortalTabEnabled
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-stone-800 text-stone-400'
                            }`}
                          >
                            {portalSettings.classifiedsPortalTabEnabled ? 'ON' : 'OFF'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={savingPortalSettings}
                          onClick={() =>
                            updatePortalSettings(
                              { classifiedsTopNavLinkEnabled: !portalSettings.classifiedsTopNavLinkEnabled },
                              currentUser?.email || 'admin'
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 flex items-center justify-between font-semibold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Tag className="w-3.5 h-3.5 text-stone-400" />
                            <span>Top Nav Classifieds</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              portalSettings.classifiedsTopNavLinkEnabled
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-stone-800 text-stone-400'
                            }`}
                          >
                            {portalSettings.classifiedsTopNavLinkEnabled ? 'ON' : 'OFF'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={savingPortalSettings}
                          onClick={() =>
                            updatePortalSettings(
                              {
                                tradingCardsPortalTabEnabled: !portalSettings.tradingCardsPortalTabEnabled,
                                tradingCardsTruckCheckInEnabled: !portalSettings.tradingCardsPortalTabEnabled
                              },
                              currentUser?.email || 'admin'
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 flex items-center justify-between font-semibold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Layers className="w-3.5 h-3.5 text-stone-400" />
                            <span>Trading Cards</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              portalSettings.tradingCardsPortalTabEnabled
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-stone-800 text-stone-400'
                            }`}
                          >
                            {portalSettings.tradingCardsPortalTabEnabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      </div>

                      <Link
                        to="/admin?tab=foodie-portal"
                        onClick={() => setAdminPopoverOpen(false)}
                        className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-black flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <span>Open Portal Manager</span>
                      </Link>
                    </div>
                  )}
                </div>
              )}

              <Link
                to="/catering"
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black inline-flex items-center gap-1.5 shadow-2xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Request Catering</span>
              </Link>

              {currentUser && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-stone-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              )}
            </div>
          </div>

          {/* Single Unified Horizontal Tab Bar */}
          <nav
            aria-label="Foodie Portal Sections"
            className="flex items-center gap-1 overflow-x-auto scrollbar-none pt-2 border-t border-stone-100 dark:border-slate-800/80 -mx-1 px-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    handleSectionChange(item.id);
                    if (item.id === 'messenger') {
                      setShowAlertBanner(false);
                    }
                  }}
                  className={`min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-stone-950 text-white dark:bg-amber-400 dark:text-stone-950 shadow-2xs'
                      : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive
                        ? 'text-amber-400 dark:text-stone-950'
                        : 'text-stone-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="hidden sm:inline">{item.label}</span>
                  <span className="sm:hidden">{item.shortLabel}</span>
                  {item.count !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none tabular-nums ${
                        item.highlightCount
                          ? 'bg-rose-500 text-white'
                          : isActive
                          ? 'bg-white/20 text-white dark:bg-stone-950/15 dark:text-stone-950'
                          : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Single Full-Width Content Workspace */}
        <section className="min-w-0">
          {activeSection === 'messenger' ? (
            <MessengerDashboard allTrucks={trucks || []} />
          ) : activeSection === 'classifieds' ? (
            <FoodieClassifiedsManager />
          ) : (
            <FoodieProfile
              activeTabOverride={activeSection}
              onTabChange={(tab) => handleSectionChange(tab as FoodieDashboardSection)}
              hideShellChrome={true}
              onCountsChange={setPortalCounts}
            />
          )}
        </section>
      </div>
    </>
  );
}
