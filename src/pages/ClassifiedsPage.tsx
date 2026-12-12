import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Search,
  Plus,
  Truck,
  Wrench,
  Zap,
  Building,
  MapPin,
  MessageSquare,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Star,
  UserPlus,
  ExternalLink,
  SlidersHorizontal,
  ShieldCheck,
  Mail,
  Phone,
} from 'lucide-react';
import { useAuth } from '../firebase';
import {
  ClassifiedListing,
  ClassifiedCategory,
  ClassifiedCondition,
  ClassifiedInquiry,
} from '../types';
import {
  CLASSIFIED_CATEGORIES,
  CLASSIFIED_CONDITIONS,
  classifiedsService,
  resolveClassifiedImageUrl,
} from '../services/classifiedsService';
import { useFoodiePortalSettings } from '../services/foodiePortalSettingsService';
import { FoodieAuthPromptModal } from '../components/classifieds/FoodieAuthPromptModal';
import { ClassifiedAdComposerModal } from '../components/classifieds/ClassifiedAdComposerModal';
import { ClassifiedDetailModal } from '../components/classifieds/ClassifiedDetailModal';

export function ClassifiedsPage() {
  const { currentUser, userProfile, role, isSuperAdmin } = useAuth();
  const { config: foodiePortalConfig } = useFoodiePortalSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  // Data state
  const [listings, setListings] = useState<ClassifiedListing[]>([]);
  const [myInquiries, setMyInquiries] = useState<ClassifiedInquiry[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & Search state
  const [activeView, setActiveView] = useState<'marketplace' | 'my_listings'>('marketplace');
  const [selectedCategory, setSelectedCategory] = useState<ClassifiedCategory | 'all'>('all');
  const [selectedCondition, setSelectedCondition] = useState<ClassifiedCondition | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price_asc' | 'price_desc'>('featured');
  const [showSoldListings, setShowSoldListings] = useState(true);

  // Modals state
  const [showAuthPromptModal, setShowAuthPromptModal] = useState(false);
  const [showComposerModal, setShowComposerModal] = useState(false);
  const [editingListing, setEditingListing] = useState<ClassifiedListing | null>(null);
  const [selectedListing, setSelectedListing] = useState<ClassifiedListing | null>(null);

  // UI Alerts
  const [feedbackAlert, setFeedbackAlert] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showAlert = (type: 'success' | 'error', message: string) => {
    setFeedbackAlert({ type, message });
    setTimeout(() => setFeedbackAlert(null), 5000);
  };

  // Subscribe to public listings
  useEffect(() => {
    setLoading(true);
    const unsub = classifiedsService.subscribeToListings((items) => {
      setListings(items);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Subscribe to seller's incoming buyer inquiries when signed in
  useEffect(() => {
    if (!currentUser?.uid) {
      setMyInquiries([]);
      return;
    }
    const unsub = classifiedsService.subscribeToSellerInquiries(currentUser.uid, (inqs) => {
      setMyInquiries(inqs);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  // Handle ?post=true query param when returning from Foodie Account Sign-Up
  useEffect(() => {
    const shouldPost = searchParams.get('post') === 'true';
    const catParam = searchParams.get('category') as ClassifiedCategory | null;
    if (catParam && CLASSIFIED_CATEGORIES.some((c) => c.id === catParam)) {
      setSelectedCategory(catParam);
    }

    if (shouldPost) {
      if (currentUser) {
        setEditingListing(null);
        setShowComposerModal(true);
        // Clean URL parameter after opening composer
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('post');
        setSearchParams(nextParams, { replace: true });
      } else {
        setShowAuthPromptModal(true);
      }
    }
  }, [searchParams, currentUser, setSearchParams]);

  const handleOpenPostAd = () => {
    if (!currentUser) {
      setShowAuthPromptModal(true);
      return;
    }
    setEditingListing(null);
    setShowComposerModal(true);
  };

  const handleSelectListing = (item: ClassifiedListing) => {
    setSelectedListing(item);
    classifiedsService.incrementViewCount(item.id).catch(() => {});
  };

  const handleToggleStatus = async (
    item: ClassifiedListing,
    nextStatus: ClassifiedListing['status']
  ) => {
    try {
      await classifiedsService.updateListingStatus(item.id, nextStatus);
      showAlert(
        'success',
        `Listing "${item.title}" updated to ${nextStatus.toUpperCase()}.`
      );
      if (selectedListing?.id === item.id) {
        setSelectedListing({ ...item, status: nextStatus });
      }
    } catch (err: any) {
      showAlert('error', 'Failed to update listing status: ' + (err?.message || 'Permission denied'));
    }
  };

  const handleToggleFeatured = async (item: ClassifiedListing) => {
    try {
      const nextVal = !item.isFeatured;
      await classifiedsService.toggleFeatured(item.id, nextVal);
      showAlert(
        'success',
        nextVal
          ? `"${item.title}" added to Featured Spotlight.`
          : `"${item.title}" removed from Featured Spotlight.`
      );
      if (selectedListing?.id === item.id) {
        setSelectedListing({ ...item, isFeatured: nextVal });
      }
    } catch (err: any) {
      showAlert('error', 'Failed to update featured state: ' + (err?.message || 'Permission denied'));
    }
  };

  const handleDeleteListing = async (item: ClassifiedListing) => {
    try {
      await classifiedsService.deleteListing(item.id);
      showAlert('success', `Classified ad "${item.title}" permanently removed.`);
      if (selectedListing?.id === item.id) {
        setSelectedListing(null);
      }
    } catch (err: any) {
      showAlert('error', 'Failed to delete listing: ' + (err?.message || 'Permission denied'));
    }
  };

  // Public filtered listings (exclude flagged/archived from public view)
  const visibleListings = useMemo(() => {
    return listings
      .filter((item) => {
        if (item.status === 'flagged' || item.status === 'archived') return false;
        if (!showSoldListings && item.status === 'sold') return false;
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        if (selectedCondition !== 'all' && item.condition !== selectedCondition) return false;
        if (maxPrice.trim() && !isNaN(Number(maxPrice)) && Number(maxPrice) > 0) {
          if (item.price > Number(maxPrice)) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchTitle = item.title.toLowerCase().includes(q);
          const matchDesc = item.description.toLowerCase().includes(q);
          const matchCity = item.city.toLowerCase().includes(q);
          const matchMake = (item.specs?.makeModel || '').toLowerCase().includes(q);
          if (!matchTitle && !matchDesc && !matchCity && !matchMake) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'featured') {
          if (a.isFeatured && !b.isFeatured) return -1;
          if (!a.isFeatured && b.isFeatured) return 1;
        }
        if (sortBy === 'price_asc') return (a.price || 0) - (b.price || 0);
        if (sortBy === 'price_desc') return (b.price || 0) - (a.price || 0);
        const timeA = typeof a.createdAt === 'number' ? a.createdAt : 0;
        const timeB = typeof b.createdAt === 'number' ? b.createdAt : 0;
        return timeB - timeA;
      });
  }, [
    listings,
    showSoldListings,
    selectedCategory,
    selectedCondition,
    maxPrice,
    searchQuery,
    sortBy,
  ]);

  const myListings = useMemo(() => {
    if (!currentUser?.uid) return [];
    return listings.filter((item) => item.sellerId === currentUser.uid);
  }, [listings, currentUser?.uid]);

  const unreadInquiriesCount = useMemo(
    () => myInquiries.filter((i) => i.status === 'unread').length,
    [myInquiries]
  );

  const formatPrice = (item: ClassifiedListing) => {
    if (item.priceType === 'contact') return 'Contact for Price';
    const base = `$${Number(item.price || 0).toLocaleString()}`;
    if (item.priceType === 'obo') return `${base} OBO`;
    if (item.priceType === 'lease_monthly') return `${base}/mo`;
    return base;
  };

  const formatRelativeDate = (timestamp: any) => {
    const ms =
      typeof timestamp === 'number'
        ? timestamp
        : timestamp?.seconds
          ? timestamp.seconds * 1000
          : Date.now();
    const diffHours = Math.max(1, Math.round((Date.now() - ms) / (1000 * 60 * 60)));
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.round(diffHours / 24);
    return `${diffDays}d ago`;
  };

  const isClassifiedsDisabled =
    !foodiePortalConfig.classifiedsTopNavLinkEnabled &&
    !foodiePortalConfig.classifiedsPortalTabEnabled;

  if (isClassifiedsDisabled && !isSuperAdmin) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center mx-auto text-slate-500">
          <Truck className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Classifieds Marketplace is Currently Offline
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            The equipment &amp; food truck classifieds directory is currently disabled. Explore live food truck schedules, menus, or event catering instead.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-sm font-bold hover:opacity-90 transition-opacity"
          >
            Return Home
          </Link>
          <Link
            to="/trucks"
            className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-sm font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Browse Food Trucks
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Food Trucks & Commercial Kitchen Equipment Classifieds | Community Food Trucks</title>
        <meta
          name="description"
          content="Browse turn-key food trucks for sale, concession trailers, commercial flat-top griddles, quiet inverter generators, and commissary kitchen bays. Sign up with a free Foodie account to post classified ads."
        />
      </Helmet>

      <div className="space-y-8">
        {isClassifiedsDisabled && isSuperAdmin && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Super Admin Preview: Classifieds is currently toggled <strong>OFF</strong> and hidden from public visitors.
              </span>
            </div>
            <Link
              to="/admin"
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors"
            >
              Manage in Admin Console
            </Link>
          </div>
        )}
        {/* Storefront Hero Banner */}
        <section className="rounded-2xl bg-slate-900 text-white border border-slate-800 p-6 sm:p-8 lg:p-10 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
                <span>Commercial Exchange & Equipment Classifieds</span>
                <span aria-hidden="true">·</span>
                <span>Pacific Northwest & Greater Bellevue</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight max-w-2xl">
                Buy & Sell Turn-Key Food Trucks, Commercial Kitchen Gear & Commissary Space
              </h1>

              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                Browse verified mobile kitchens, stainless cooking equipment, quiet inverter generators, and health-approved commissary bays. Sign in or register a free Foodie account to post your classified listing in minutes.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleOpenPostAd}
                  className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-xs transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{currentUser ? 'Post Classified Ad' : 'Sign Up as a Foodie to Post Ad'}</span>
                </button>

                {!currentUser && (
                  <Link
                    to="/auth?mode=signup&next=%2Fclassifieds%3Fpost%3Dtrue"
                    className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4 text-amber-400" />
                    <span>Create Free Foodie Account</span>
                  </Link>
                )}

                {isSuperAdmin && (
                  <Link
                    to="/admin?tab=classifieds"
                    className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Open Admin Moderation Console</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Right Summary Metrics Panel */}
            <div className="lg:col-span-4 grid grid-cols-2 gap-3 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800/80">
                <span className="text-xs text-slate-400 block">Active Listings</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-white mt-0.5 block">
                  {listings.filter((l) => l.status === 'active').length}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800/80">
                <span className="text-xs text-slate-400 block">Trucks & Trailers</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-0.5 block">
                  {listings.filter((l) => l.category === 'trucks_trailers' && l.status !== 'flagged').length}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800/80">
                <span className="text-xs text-slate-400 block">Kitchen & POS Gear</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-0.5 block">
                  {
                    listings.filter(
                      (l) =>
                        (l.category === 'kitchen_equipment' ||
                          l.category === 'generators_parts_pos') &&
                        l.status !== 'flagged'
                    ).length
                  }
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800/80">
                <span className="text-xs text-slate-400 block">Seller Fee</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-indigo-400 mt-0.5 block">
                  $0 Free
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Action Feedback Banner */}
        {feedbackAlert && (
          <div
            className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
              feedbackAlert.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {feedbackAlert.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{feedbackAlert.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackAlert(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Workspace Mode Switcher & Category Filter Bar */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            {/* Category Tabs (Interactive Segmented Controls) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              <button
                type="button"
                onClick={() => {
                  setActiveView('marketplace');
                  setSelectedCategory('all');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeView === 'marketplace' && selectedCategory === 'all'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All Classifieds ({listings.filter((l) => l.status !== 'flagged' && l.status !== 'archived').length})
              </button>

              {CLASSIFIED_CATEGORIES.map((cat) => {
                const Icon =
                  cat.id === 'trucks_trailers'
                    ? Truck
                    : cat.id === 'kitchen_equipment'
                      ? Wrench
                      : cat.id === 'generators_parts_pos'
                        ? Zap
                        : Building;
                const count = listings.filter(
                  (l) => l.category === cat.id && l.status !== 'flagged' && l.status !== 'archived'
                ).length;
                const isActive = activeView === 'marketplace' && selectedCategory === cat.id;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveView('marketplace');
                      setSelectedCategory(cat.id);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{cat.shortLabel}</span>
                    <span className="font-mono tabular-nums opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>

            {/* Right: My Listings & Inquiries Switcher (For Signed-In Foodies) */}
            {currentUser && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setActiveView(activeView === 'my_listings' ? 'marketplace' : 'my_listings')
                  }
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                    activeView === 'my_listings'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>
                    My Ads ({myListings.length}) & Inquiries ({myInquiries.length})
                  </span>
                  {unreadInquiriesCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono tabular-nums">
                      {unreadInquiriesCount} new
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Search & Secondary Filters Row */}
          {activeView === 'marketplace' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search food trucks, Vulcan griddle, generator, city..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="lg:col-span-2">
                <select
                  value={selectedCondition}
                  onChange={(e) => setSelectedCondition(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="all">All Conditions</option>
                  {CLASSIFIED_CONDITIONS.map((cond) => (
                    <option key={cond.id} value={cond.id}>
                      {cond.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <input
                  type="number"
                  min="0"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Max Price ($)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </div>

              <div className="lg:col-span-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="featured">Sort: Featured First</option>
                  <option value="newest">Sort: Newest Listed</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>

              <div className="lg:col-span-1 flex items-center justify-end">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showSoldListings}
                    onChange={(e) => setShowSoldListings(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Show Sold</span>
                </label>
              </div>
            </div>
          )}
        </section>

        {/* VIEW 1: PUBLIC CLASSIFIEDS MARKETPLACE GRID */}
        {activeView === 'marketplace' && (
          <section className="space-y-4">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden animate-pulse"
                  >
                    <div className="aspect-4/3 bg-slate-200 dark:bg-slate-800" />
                    <div className="p-5 space-y-3">
                      <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
                      <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-5/6" />
                      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : visibleListings.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-4">
                <SlidersHorizontal className="w-10 h-10 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    No Matching Classified Listings Found
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Try clearing your search filters or be the first to list a food truck or piece of kitchen equipment in this category.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedCondition('all');
                      setSearchQuery('');
                      setMaxPrice('');
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenPostAd}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Post Classified Ad
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {visibleListings.map((item) => {
                  const catInfo = CLASSIFIED_CATEGORIES.find((c) => c.id === item.category);
                  const condInfo = CLASSIFIED_CONDITIONS.find((c) => c.id === item.condition);
                  const isOwner = Boolean(currentUser?.uid && currentUser.uid === item.sellerId);

                  return (
                    <article
                      key={item.id}
                      onClick={() => handleSelectListing(item)}
                      className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                    >
                      <div>
                        {/* 4:3 Product Image Container */}
                        <div className="relative aspect-4/3 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden border-b border-slate-100 dark:border-slate-800">
                          <img
                            src={resolveClassifiedImageUrl(item.primaryImage, item.category)}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.dataset.fallbackApplied) return;
                              img.dataset.fallbackApplied = '1';
                              img.src = resolveClassifiedImageUrl(undefined, item.category);
                            }}
                          />
                          {item.status === 'sold' ? (
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-bold uppercase tracking-wider">
                              Sold
                            </span>
                          ) : item.isFeatured ? (
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-slate-900/90 text-amber-400 text-xs font-semibold">
                              Featured Spotlight
                            </span>
                          ) : null}
                        </div>

                        {/* Card Content */}
                        <div className="p-5 space-y-2.5">
                          {/* Unboxed Metadata with middot separators (Zero-Pill Discipline) */}
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                            <span>{catInfo?.shortLabel || 'Classifieds'}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {item.city}, {item.state}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeDate(item.createdAt)}</span>
                          </div>

                          <h2 className="text-base font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2 leading-snug">
                            {item.title}
                          </h2>

                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>

                          {/* Key Technical Specs Row */}
                          <div className="pt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                            <span>{condInfo?.label || item.condition}</span>
                            {item.specs?.year && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.specs.year}</span>
                              </>
                            )}
                            {item.specs?.lengthFeet && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.specs.lengthFeet} ft</span>
                              </>
                            )}
                            {item.specs?.dimensions && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.specs.dimensions}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Card Footer: Price & Quick Action */}
                      <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                        <div className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatPrice(item)}
                        </div>

                        <div className="flex items-center gap-2">
                          {(isOwner || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingListing(item);
                                setShowComposerModal(true);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                          <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 group-hover:underline whitespace-nowrap">
                            View Specs & Contact →
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* VIEW 2: SELLER'S MY LISTINGS & BUYER INQUIRIES */}
        {activeView === 'my_listings' && currentUser && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* My Posted Listings (7 cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    My Classified Listings ({myListings.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Manage your active food truck and equipment ads, update prices, or mark items as Sold.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenPostAd}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Post New Ad</span>
                </button>
              </div>

              {myListings.length === 0 ? (
                <div className="p-8 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                  <Truck className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    You haven’t posted any classified ads yet
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Have a food truck, trailer, commercial griddle, or generator to sell? Post it for free with your Foodie account.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenPostAd}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Create Your First Listing
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {myListings.map((item) => (
                    <div
                      key={item.id}
                      className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={resolveClassifiedImageUrl(item.primaryImage, item.category)}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fallbackApplied) return;
                            img.dataset.fallbackApplied = '1';
                            img.src = resolveClassifiedImageUrl(undefined, item.category);
                          }}
                          className="w-20 aspect-4/3 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-semibold uppercase text-slate-700 dark:text-slate-300">
                              {item.status}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                              {formatPrice(item)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {item.viewsCount || 1} views
                            </span>
                          </div>
                          <h3
                            onClick={() => handleSelectListing(item)}
                            className="text-sm font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer truncate"
                          >
                            {item.title}
                          </h3>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleStatus(
                              item,
                              item.status === 'sold' ? 'active' : 'sold'
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          {item.status === 'sold' ? 'Mark Active' : 'Mark Sold'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingListing(item);
                            setShowComposerModal(true);
                          }}
                          className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 cursor-pointer"
                          title="Edit Listing"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteListing(item)}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 hover:bg-rose-100 cursor-pointer"
                          title="Delete Listing"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Incoming Buyer Inquiries (5 cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Buyer Inquiries & Offers ({myInquiries.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Direct messages and purchase offers submitted on your classified listings.
                </p>
              </div>

              {myInquiries.length === 0 ? (
                <div className="p-8 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                  <MessageSquare className="w-7 h-7 text-slate-400 mx-auto" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    No buyer inquiries received yet
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    When prospective buyers message you or submit an offer on your listings, they will appear right here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {myInquiries.map((inq) => (
                    <div
                      key={inq.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            {inq.buyerName}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            Re: {inq.listingTitle}
                          </span>
                        </div>
                        {inq.offerAmount && (
                          <span className="text-xs font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            Offer: ${inq.offerAmount.toLocaleString()}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                        {inq.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <a
                            href={`mailto:${inq.buyerEmail}?subject=${encodeURIComponent(
                              `Re: ${inq.listingTitle}`
                            )}`}
                            onClick={() =>
                              classifiedsService
                                .updateInquiryStatus(inq.id, 'replied')
                                .catch(() => {})
                            }
                            className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Mail className="w-3 h-3" />
                            <span>Reply via Email</span>
                          </a>
                          {inq.buyerPhone && (
                            <a
                              href={`tel:${inq.buyerPhone}`}
                              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 font-mono tabular-nums"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{inq.buyerPhone}</span>
                            </a>
                          )}
                        </div>

                        {inq.status === 'unread' && (
                          <button
                            type="button"
                            onClick={() =>
                              classifiedsService
                                .updateInquiryStatus(inq.id, 'read')
                                .catch(() => {})
                            }
                            className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
                          >
                            Mark Read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Modals */}
      <FoodieAuthPromptModal
        isOpen={showAuthPromptModal}
        onClose={() => setShowAuthPromptModal(false)}
        returnPath="/classifieds?post=true"
      />

      {currentUser && (
        <ClassifiedAdComposerModal
          isOpen={showComposerModal}
          onClose={() => {
            setShowComposerModal(false);
            setEditingListing(null);
          }}
          editingListing={editingListing}
          currentUserUid={currentUser.uid}
          currentUserName={
            currentUser.displayName || userProfile?.name || currentUser.email?.split('@')[0] || 'Bellevue Foodie'
          }
          currentUserEmail={currentUser.email || userProfile?.email || ''}
          currentUserPhone={userProfile?.phone || ''}
          currentUserRole={role || 'foodie'}
          isSuperAdmin={isSuperAdmin}
          onSuccess={(saved, isEdit) => {
            showAlert(
              'success',
              isEdit
                ? `Updated classified listing "${saved.title}".`
                : `Your classified ad "${saved.title}" is now live on the marketplace!`
            );
          }}
        />
      )}

      <ClassifiedDetailModal
        listing={selectedListing}
        onClose={() => setSelectedListing(null)}
        currentUserUid={currentUser?.uid}
        currentUserName={currentUser?.displayName || userProfile?.name || ''}
        currentUserEmail={currentUser?.email || userProfile?.email || ''}
        isSuperAdmin={isSuperAdmin}
        onEditListing={(item) => {
          setSelectedListing(null);
          setEditingListing(item);
          setShowComposerModal(true);
        }}
        onDeleteListing={handleDeleteListing}
        onToggleStatus={handleToggleStatus}
        onToggleFeatured={handleToggleFeatured}
      />
    </>
  );
}
