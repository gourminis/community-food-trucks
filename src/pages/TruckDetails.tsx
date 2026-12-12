import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '../firebase';
import { Truck, MenuItem, Schedule, Location } from '../types';
import { useTruck, useMenuItems, useSchedules, useLocations, useTrucks } from '../hooks/useFirestore';
import { 
  MapPin, 
  Globe, 
  Instagram, 
  Mail, 
  Phone, 
  ArrowLeft, 
  Image as ImageIcon, 
  Calendar, 
  Clock, 
  Utensils, 
  Settings, 
  Navigation as NavigationIcon,
  ChevronRight,
  Sparkles,
  AlertCircle,
  ZoomIn,
  Maximize2,
  Minimize2,
  Bell,
  BellRing,
  Check,
  MessageSquare,
  Radio,
  Truck as TruckIcon,
  Layers
} from 'lucide-react';
import { MenuPhotoModal } from '../components/menu/MenuPhotoModal';
import { SubscribeModal } from '../components/trucks/SubscribeModal';
import { FavoriteButton } from '../components/trucks/FavoriteButton';
import { ShareButton } from '../components/common/ShareButton';
import { AddToCalendarButton } from '../components/calendar/AddToCalendarButton';
import { subscriptionService } from '../services/subscriptionService';
import { FoodTruckChatModal } from '../components/messaging/FoodTruckChatModal';
import { TruckReviewsSection } from '../components/truck/TruckReviewsSection';
import { qrAnalyticsService } from '../services/qrAnalyticsService';
import { getTruckCoverImage, getTruckLogoImage, getTruckProfileImage } from '../utils/defaultImages';
import { ConversationType } from '../types';
import { ClaimListingModal } from '../components/common/ClaimListingModal';
import { TruckCardCheckInModal } from '../components/foodie/FoodTruckTradingCardVault';
import { tradingCardService, FoodieTradingCard, RARITY_METADATA } from '../services/tradingCardService';
import { useFoodiePortalSettings } from '../services/foodiePortalSettingsService';

function formatPhoneNumber(phone?: string): string {
  if (!phone) return '';
  const cleaned = ('' + phone).replace(/\D/g, '');
  const match = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
  if (match) {
    return `(${match[1]}) ${match[2]}-${match[3]}`;
  }
  return phone;
}

function normalizeUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `https://${url}`;
}

export function TruckDetails() {
  const { truckId } = useParams<{ truckId: string }>();
  // 1. POSITION NATIVE INITIALIZATION GUARDS:
  // Evaluate logged-in user's role variables cleanly at the absolute top of the component
  const { currentUser, userProfile, isTruckOwner, isSuperAdmin, role } = useAuth();
  const { config: foodiePortalSettings } = useFoodiePortalSettings();
  const currentUserRole = userProfile?.role || role || (isTruckOwner ? 'truck_owner' : isSuperAdmin ? 'super_admin' : 'foodie');

  const { data: truck, loading: truckLoading, error: truckError } = useTruck(truckId);
  const { data: menuItems, loading: menuLoading } = useMenuItems(truckId);
  const { data: rawSchedules, loading: schedLoading } = useSchedules(truckId);
  const { data: rawLocations } = useLocations();
  const { data: allTrucks } = useTrucks();

  const [logoError, setLogoError] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isMenuPhotoOpen, setIsMenuPhotoOpen] = useState(false);
  const [isTruckPhotoOpen, setIsTruckPhotoOpen] = useState(false);
  const [photoFitMode, setPhotoFitMode] = useState<'cover' | 'contain'>('cover');
  const [isSubscribeModalOpen, setIsSubscribeModalOpen] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [isChatModalOpen, setIsChatModalOpen] = useState(false);
  const [chatInitialTab, setChatInitialTab] = useState<ConversationType>('user_to_truck');
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [isCardCheckInModalOpen, setIsCardCheckInModalOpen] = useState(false);
  const [collectedCard, setCollectedCard] = useState<FoodieTradingCard | undefined>(undefined);

  useEffect(() => {
    if (!truckId) return;
    tradingCardService
      .getUserCards(currentUser?.uid)
      .then((map) => {
        setCollectedCard(map[truckId]);
      })
      .catch(() => {});
  }, [truckId, currentUser?.uid]);

  const locationsMap = useMemo(() => {
    const locMap: Record<string, Location> = {};
    rawLocations.forEach(loc => {
      locMap[loc.id] = loc;
    });
    return locMap;
  }, [rawLocations]);

  const schedules = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return rawSchedules
      .filter(s => s.date >= today)
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  }, [rawSchedules]);

  const loading = truckLoading || menuLoading || schedLoading;
  const error = truckError ? 'Failed to load truck details.' : (!truckLoading && !truck ? 'Food truck not found.' : '');

  useEffect(() => {
    if (!truckId) return;
    subscriptionService.getSubscriberCount(truckId)
      .then(count => setSubscriberCount(count))
      .catch(() => {});

    const activeEmail = currentUser?.email || localStorage.getItem('bellevue_trucks_subscriber_email');
    if (activeEmail) {
      subscriptionService.isSubscribed(truckId, activeEmail)
        .then(sub => setIsSubscribed(sub))
        .catch(() => {});
    }
  }, [truckId, currentUser?.email]);

  // Fallback QR Scan Location Tracking if user lands directly with QR params
  useEffect(() => {
    if (!truckId || !truck) return;
    const params = new URLSearchParams(window.location.search);
    const isQrSource = params.get('qr_source') || params.get('qr') || params.get('preset');
    if (isQrSource) {
      const preset = (params.get('preset') || 'menu') as any;
      const locId = params.get('loc') || 'unassigned';
      qrAnalyticsService.recordScan({
        truckId: truck.id,
        truckName: truck.name,
        presetType: preset,
        locationId: locId,
        referrer: document.referrer
      }).catch(err => console.warn('TruckDetails fallback scan tracking:', err));
    }
  }, [truckId, truck]);

  // Smoothly scroll to the Menu & Specialties section when opened via Live Menu QR scan (#menu or ?qr_action=menu)
  useEffect(() => {
    if (loading || !truck) return;
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash;
    const wantsMenu =
      hash === '#menu' ||
      hash === '#menu-section' ||
      params.get('qr_action') === 'menu' ||
      params.get('preset') === 'menu';

    if (wantsMenu) {
      const timer = setTimeout(() => {
        const menuEl = document.getElementById('menu');
        if (menuEl) {
          menuEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [loading, truck]);

  // Smoothly scroll to the Menu & Specialties section when opened via Live Menu QR scan (#menu or ?qr_action=menu)
  useEffect(() => {
    if (loading || !truck) return;
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash;
    const wantsMenu =
      hash === '#menu' ||
      hash === '#menu-section' ||
      params.get('qr_action') === 'menu' ||
      params.get('preset') === 'menu';

    if (wantsMenu) {
      const timer = setTimeout(() => {
        const menuEl = document.getElementById('menu');
        if (menuEl) {
          menuEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [loading, truck]);

  if (loading) {
    return (
      <div className="animate-pulse space-y-8 max-w-5xl mx-auto">
        <div className="h-6 bg-slate-200 rounded w-32" />
        <div className="h-72 bg-slate-200 rounded-2xl w-full" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2 h-64 bg-slate-100 rounded-2xl" />
          <div className="h-64 bg-slate-100 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !truck) {
    return (
      <div className="text-center py-16 max-w-md mx-auto space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center mx-auto">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Truck Not Found</h2>
        <p className="text-sm text-slate-600">{error || 'The food truck you requested could not be located.'}</p>
        <Link 
          to="/trucks" 
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Return to All Trucks</span>
        </Link>
      </div>
    );
  }

  const isOwner = currentUser && truck.ownerId && currentUser.uid === truck.ownerId;
  const bannerImage = getTruckCoverImage(truck);
  const displayLogo = (!logoError) ? getTruckLogoImage(truck) : getTruckLogoImage(null);
  const hasLogo = Boolean(displayLogo);
  const formattedPhone = formatPhoneNumber(truck.phone);
  const websiteUrl = normalizeUrl(truck.website);

  const menuCategories = Array.from(new Set(menuItems.map(item => item.category || 'General Menu'))).filter(Boolean);
  const filteredMenuItems = selectedCategory === 'All'
    ? menuItems
    : menuItems.filter(item => (item.category || 'General Menu') === selectedCategory);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <Helmet>
        <title>{`${truck.name} – Food Truck Menu & Schedules Bellevue`}</title>
        <meta name="description" content={truck.description ? (truck.description.length > 150 ? truck.description.substring(0, 150) + '...' : truck.description) : `Schedules, active locations, and catering inquiries for ${truck.name} in Bellevue and Washington State.`} />
        <link rel="canonical" href={window.location.href} />
        
        {/* Open Graph / Facebook */}
        <meta property="og:type" content="website" />
        <meta property="og:title" content={`${truck.name} – Food Truck Bellevue`} />
        <meta property="og:description" content={truck.description || `Schedules, active locations, and catering inquiries for ${truck.name} in Bellevue.`} />
        <meta property="og:image" content={getTruckProfileImage(truck) || '/favicon.ico'} />
        <meta property="og:url" content={window.location.href} />

        {/* Twitter / X */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${truck.name} – Food Truck Bellevue`} />
        <meta name="twitter:description" content={truck.description || `Schedules, active locations, and catering inquiries for ${truck.name} in Bellevue.`} />
        <meta name="twitter:image" content={getTruckProfileImage(truck) || '/favicon.ico'} />

        {/* Schema.org Structured Data (JSON-LD) for FoodEstablishment */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FoodEstablishment",
            "@id": `${window.location.origin}/trucks/${truck.id}`,
            "name": truck.name,
            "image": getTruckProfileImage(truck) || '',
            "logo": getTruckLogoImage(truck) || '',
            "description": truck.description || '',
            "telephone": truck.phone || '',
            "url": `${window.location.origin}/trucks/${truck.id}`,
            "servesCuisine": truck.cuisine || 'Street Food',
            "priceRange": truck.priceCategory || '$$',
            "hasOfferCatalog": {
              "@type": "OfferCatalog",
              "name": `${truck.name} Menu offerings`,
              "itemListElement": menuItems.slice(0, 8).map((item, index) => ({
                "@type": "Offer",
                "position": index + 1,
                "itemOffered": {
                  "@type": "MenuItem",
                  "name": item.name,
                  "description": item.description,
                  "offers": {
                    "@type": "Offer",
                    "price": item.price,
                    "priceCurrency": "USD"
                  }
                }
              }))
            }
          })}
        </script>
      </Helmet>

      {/* Breadcrumb & Navigation Bar */}
      <div className="flex items-center justify-between">
        <Link 
          to="/trucks" 
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Food Trucks</span>
        </Link>

        {isOwner && (
          <Link
            to={`/portal/truck/${truck.id}`}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 rounded-xl text-xs font-semibold transition-colors shadow-2xs"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Manage in Owner Dashboard</span>
          </Link>
        )}
      </div>

      {/* Main Profile & Hero Container */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Visual Banner - Expanded Height to showcase the full Food Truck Photo */}
        <div className={`relative w-full ${
          photoFitMode === 'contain' 
            ? 'h-96 sm:h-[480px] md:h-[560px] lg:h-[640px] bg-slate-950' 
            : 'h-80 sm:h-[440px] md:h-[520px] lg:h-[580px] bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900'
        } overflow-hidden transition-all duration-300`}>
          {bannerImage ? (
            <div 
              onClick={() => setIsTruckPhotoOpen(true)}
              className="relative w-full h-full cursor-pointer group/banner"
              title="Click to view full photo in high-resolution"
            >
              <img 
                src={bannerImage} 
                alt={`${truck.name} banner`} 
                className={`w-full h-full ${
                  photoFitMode === 'contain' 
                    ? 'object-contain object-center' 
                    : 'object-cover object-center group-hover/banner:scale-[1.015] transition-transform duration-500'
                } opacity-95`} 
                referrerPolicy="no-referrer"
              />
              {/* Subtle top vignette for status badges and bottom gradient strictly for anchoring logo/title */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/30 pointer-events-none" />

              {/* Floating Zoom / Expand Cue */}
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/banner:opacity-100 transition-opacity pointer-events-none">
                <div className="px-4 py-2 bg-slate-900/85 text-white rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold backdrop-blur-xs border border-white/20 transform translate-y-2 group-hover/banner:translate-y-0 transition-transform">
                  <ZoomIn className="h-4 w-4 text-indigo-400" />
                  <span>Click to zoom & inspect full truck photo</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#818cf8_1px,transparent_1px)] [background-size:20px_20px]" />
          )}

          {/* Top Controls: Status Badges & Photo Viewing Mode Controls */}
          <div className="absolute top-4 inset-x-4 sm:inset-x-6 flex items-center justify-between pointer-events-none z-10">
            {/* View Mode & Zoom Actions */}
            {bannerImage && (
              <div className="flex items-center gap-1.5 pointer-events-auto bg-slate-900/75 backdrop-blur-md p-1 rounded-xl border border-white/15 text-white shadow-md">
                <button
                  type="button"
                  onClick={() => setPhotoFitMode(prev => prev === 'cover' ? 'contain' : 'cover')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg hover:bg-white/10 transition-colors flex items-center gap-1.5"
                  title={photoFitMode === 'cover' ? 'Fit entire uncropped photo' : 'Fill container'}
                >
                  {photoFitMode === 'cover' ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5 text-indigo-400" />
                      <span className="hidden sm:inline">Fit Uncropped</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5 text-indigo-400" />
                      <span className="hidden sm:inline">Fill Banner</span>
                    </>
                  )}
                </button>

                <div className="w-px h-3.5 bg-white/20" />

                <button
                  type="button"
                  onClick={() => setIsTruckPhotoOpen(true)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg hover:bg-white/10 transition-colors flex items-center gap-1.5"
                  title="Open full photo lightbox"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Zoom Full</span>
                </button>
              </div>
            )}

            {/* Top Floating Status Badges */}
            <div className="flex items-center gap-2 pointer-events-auto ml-auto">
              {truck.isGhost || truck.ownerId === 'GHOST_UNCLAIMED' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-900/90 text-amber-300 border border-amber-400/30 backdrop-blur-xs shadow-xs">
                  {truck.verificationStatus === 'claim_pending'
                    ? 'Community Listed · Claim Pending Review'
                    : 'Community Listed · Unverified'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/90 text-white backdrop-blur-xs shadow-xs">
                  Verified Partner
                </span>
              )}
              {truck.priceCategory && (
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-black/60 text-white backdrop-blur-xs border border-white/20">
                  {truck.priceCategory}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Community Listed / Claim Ownership Banner for Ghost Trucks */}
        {(truck.isGhost || truck.ownerId === 'GHOST_UNCLAIMED') && (
          <div className="bg-slate-900 text-white px-6 sm:px-10 py-3.5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              <strong className="text-amber-400 font-bold">Community Listed Profile · Unverified:</strong>{' '}
              Are you the owner or operator of {truck.name}? Claim this profile to manage your menu, live locations, and catering inquiries.
            </div>
            {truck.verificationStatus === 'claim_pending' ? (
              <span className="text-xs font-bold text-amber-400 whitespace-nowrap shrink-0">
                Ownership Claim Pending Super Admin Approval
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setIsClaimModalOpen(true)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Claim This Food Truck
              </button>
            )}
          </div>
        )}

        {/* Identity & Header Information (only logo overlaps banner; title stays cleanly on high-contrast card surface) */}
        <div className="px-6 sm:px-10 pb-8 pt-3 sm:pt-4 relative">
          <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 items-start sm:items-end mb-6">
            {/* Elevated Brand Logo */}
            <div className="relative -mt-16 sm:-mt-20">
              <div className="h-28 w-28 sm:h-36 sm:w-36 rounded-2xl bg-white dark:bg-slate-900 p-1.5 shadow-md border-2 border-white dark:border-slate-800 overflow-hidden flex items-center justify-center flex-shrink-0">
                {hasLogo ? (
                  <img
                    src={displayLogo}
                    alt={`${truck.name} logo`}
                    className="w-full h-full object-cover rounded-xl"
                    onError={() => setLogoError(true)}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full rounded-xl bg-gradient-to-br from-amber-50 to-orange-100 border border-amber-200/60 flex flex-col items-center justify-center text-stone-900">
                    <span className="text-3xl sm:text-4xl font-black tracking-tight">
                      {truck.name ? truck.name.charAt(0).toUpperCase() : 'T'}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 mt-1">
                      Truck Logo
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Title, Cuisine, and Quick Meta */}
            <div className="flex-1 pb-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-950 dark:text-white tracking-tight leading-tight">
                    {truck.name}
                  </h1>
                  {truck.cuisine && (
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {truck.cuisine}
                    </span>
                  )}
                </div>

                {/* Action Buttons: Check-In Trading Card, Favorite, Share & Subscription */}
                <div className="flex flex-wrap items-center gap-2">
                  {(foodiePortalSettings.tradingCardsTruckCheckInEnabled || (isSuperAdmin && foodiePortalSettings.superAdminBypassDisabledFeatures)) && (
                    <button
                      type="button"
                      onClick={() => setIsCardCheckInModalOpen(true)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all shadow-xs cursor-pointer whitespace-nowrap shrink-0 ${
                        collectedCard
                          ? 'bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400/40'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                      title={
                        collectedCard
                          ? `${RARITY_METADATA[collectedCard.rarity].label} Card Owned (${collectedCard.visitCount} visits) — Click to log another visit`
                          : 'Check in at this food truck to unlock its 3D Collector Trading Card (+25 XP)'
                      }
                    >
                      <Layers className="h-4 w-4 shrink-0" />
                      <span>
                        {collectedCard
                          ? `${RARITY_METADATA[collectedCard.rarity].shortLabel} Card (${collectedCard.visitCount}x) · Check In`
                          : 'Collect Trading Card'}
                      </span>
                    </button>
                  )}

                  <FavoriteButton truckId={truck.id} variant="button" />
                  
                  <ShareButton
                    title={`${truck.name} - Bellevue Food Trucks`}
                    text={`Check out ${truck.name} on Bellevue Food Trucks directory!`}
                    url={window.location.href}
                    variant="button"
                  />

                  <button
                    type="button"
                    onClick={() => setIsSubscribeModalOpen(true)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs cursor-pointer ${
                      isSubscribed
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20'
                    }`}
                    title="Subscribe to automated location alerts"
                  >
                    {isSubscribed ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span>Subscribed</span>
                      </>
                    ) : (
                      <>
                        <BellRing className="h-4 w-4 text-indigo-200 animate-pulse" />
                        <span>Subscribe to Alerts</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {schedules.length > 0 && (
                <p className="text-xs sm:text-sm text-emerald-700 font-medium mt-1.5 flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" />
                  <span>Next stop: {new Date(schedules[0].date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at {locationsMap[schedules[0].locationId]?.name || 'Bellevue Zone'}</span>
                </p>
              )}
            </div>
          </div>

          {/* Details 2-Column Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-2">
            {/* Left 2 Cols: Description & Upcoming Stops */}
            <div className="md:col-span-2 space-y-8">
              {/* About Section */}
              <div>
                <h2 className="text-lg font-bold text-slate-900 mb-2 flex items-center gap-2">
                  <Utensils className="h-4 w-4 text-indigo-600" />
                  <span>About {truck.name}</span>
                </h2>
                <p className="text-slate-600 leading-relaxed whitespace-pre-line text-sm sm:text-base">
                  {truck.description || 'Welcome to our food truck! Check out our schedule below to find where we will be parking next across Bellevue.'}
                </p>

                {/* Food Truck Vehicle Photo Showcase Badge */}
                {truck.truckPhoto && (
                  <div className="mt-4 p-3 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img 
                        src={bannerImage} 
                        alt={`${truck.name} truck`} 
                        className="h-12 w-16 object-cover rounded-lg border border-slate-200 flex-shrink-0" 
                        referrerPolicy="no-referrer"
                      />
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 truncate">Food Truck Vehicle Photo</h4>
                        <p className="text-[11px] text-slate-500 truncate">Inspect full exterior branding and truck setup</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTruckPhotoOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 shadow-2xs transition-colors flex-shrink-0"
                    >
                      <ZoomIn className="h-3.5 w-3.5 text-indigo-600" />
                      <span>View Full Photo</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Upcoming Stops Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-indigo-600" />
                    <span>Upcoming Bellevue Stops</span>
                  </h2>
                  <span className="text-xs font-medium text-slate-500">
                    {schedules.length} scheduled {schedules.length === 1 ? 'stop' : 'stops'}
                  </span>
                </div>

                {schedules.length === 0 ? (
                  <div className="bg-slate-50 rounded-2xl border border-slate-200 p-6 text-center">
                    <Calendar className="h-6 w-6 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">No Upcoming Stops Scheduled</p>
                    <p className="text-xs text-slate-500 mt-0.5">Check back soon or follow their social channels for pop-up announcements.</p>
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden divide-y divide-slate-100">
                    {schedules.map(schedule => {
                      const loc = locationsMap[schedule.locationId];
                      const dateObj = new Date(schedule.date);
                      const mapsUrl = loc?.address
                        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${loc.name}, ${loc.address}, Bellevue, WA`)}`
                        : undefined;

                      return (
                        <div key={schedule.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors">
                          <div className="flex items-start gap-4">
                            {/* Date Badge */}
                            <div className="bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-xl p-2.5 text-center min-w-[64px] flex-shrink-0">
                              <div className="text-[10px] font-bold uppercase tracking-wider">
                                {dateObj.toLocaleDateString('en-US', { month: 'short' })}
                              </div>
                              <div className="text-2xl font-black leading-none mt-0.5">
                                {dateObj.toLocaleDateString('en-US', { day: 'numeric' })}
                              </div>
                              <div className="text-[10px] font-medium text-indigo-600 uppercase mt-0.5">
                                {dateObj.toLocaleDateString('en-US', { weekday: 'short' })}
                              </div>
                            </div>

                            {/* Location & Address */}
                            <div>
                              <h3 className="font-bold text-slate-900 text-base flex items-center gap-1.5">
                                <MapPin className="h-4 w-4 text-indigo-600 shrink-0" />
                                <span>{loc?.name || 'Authorized Bellevue Location'}</span>
                              </h3>
                              {loc?.address && (
                                <p className="text-xs sm:text-sm text-slate-500 mt-1 pl-5.5">
                                  {loc.address}
                                </p>
                              )}
                              {mapsUrl && (
                                <a
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline mt-1.5 pl-5.5"
                                >
                                  <NavigationIcon className="h-3 w-3" />
                                  <span>Get Google Maps Directions</span>
                                </a>
                              )}
                            </div>
                          </div>

                          {/* Operating Time & Calendar Button */}
                          <div className="sm:text-right pl-16 sm:pl-0 flex flex-col sm:items-end gap-2">
                            <div className="inline-flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700">
                              <Clock className="h-3.5 w-3.5 text-indigo-500" />
                              <span>{schedule.startTime} – {schedule.endTime}</span>
                            </div>

                            <AddToCalendarButton
                              event={{
                                title: `${truck?.name || 'Food Truck'} at ${loc?.name || 'Bellevue Spot'}`,
                                description: `${truck?.name || 'Food Truck'} (${truck?.cuisine || 'Food Truck'}) scheduled stop at ${loc?.name || 'Bellevue Spot'}. Address: ${loc?.address || 'Bellevue, WA'}`,
                                location: `${loc?.name || 'Bellevue Spot'}, ${loc?.address || 'Bellevue, WA'}`,
                                date: schedule.date,
                                startTime: schedule.startTime,
                                endTime: schedule.endTime
                              }}
                              variant="compact"
                              buttonText="Add to Calendar"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Contact, Social, and Quick Info Card */}
            <div className="space-y-6">
              {/* Real-Time Direct Contact & Messenger Card */}
              <div className="bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 p-5 rounded-2xl border border-emerald-800/60 text-white shadow-md space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 rounded-xl">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <span>Direct Owner Messenger</span>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    </h3>
                    <p className="text-[11px] text-emerald-300">
                      Firestore Real-Time Sync
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {!currentUser
                    ? `Sign in or create a free Foodie account to message ${truck.name} directly so the owner can reply right back to your inbox.`
                    : currentUserRole === 'foodie'
                      ? `Contact ${truck.name} directly for live schedule updates, dietary questions, menu specials, or catering inquiries.`
                      : `Contact ${truck.name} directly for live schedule updates, dietary questions, or catering inquiries. Food truck owners can also connect vendor-to-vendor or broadcast across the Bellevue owner network.`}
                </p>

                <div className="space-y-2 pt-1">
                  {currentUser ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setChatInitialTab('user_to_truck');
                          setIsChatModalOpen(true);
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-slate-950 transition-all shadow-sm cursor-pointer"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span>Message Owner Now</span>
                      </button>

                      {/* 2. IMPLEMENT AN EXPLICIT SECURITY FILTER GATE:
                          Hide restricted administrative action buttons for foodie accounts */}
                      {currentUserRole !== 'foodie' && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setChatInitialTab('truck_to_truck');
                              setIsChatModalOpen(true);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-[11px] font-semibold bg-slate-800/80 hover:bg-slate-700/80 text-emerald-300 border border-slate-700 transition-colors cursor-pointer"
                          >
                            <TruckIcon className="h-3.5 w-3.5" />
                            <span>Truck to Truck (Vendor Chat)</span>
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <Link
                        to={`/auth?mode=signup&redirect=${encodeURIComponent(`/trucks/${truck.id}`)}`}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-slate-950 transition-all shadow-sm"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span>Create Free Foodie Account to Chat</span>
                      </Link>
                      <Link
                        to={`/auth?mode=login&redirect=${encodeURIComponent(`/trucks/${truck.id}`)}`}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-[11px] font-semibold bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700 transition-colors"
                      >
                        <span>Already registered? Sign In</span>
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* Automated Location Alerts Card */}
              <div className="bg-gradient-to-br from-indigo-50/80 via-white to-indigo-50/40 p-5 rounded-2xl border border-indigo-100 shadow-2xs space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Live Location Alerts
                    </h3>
                    <p className="text-[11px] text-indigo-700 font-medium">
                      {subscriberCount} {subscriberCount === 1 ? 'diner subscribed' : 'diners subscribed'}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  Never miss where {truck.name} parks in Bellevue. Receive an automated email notification the second a new location is announced.
                </p>

                <button
                  type="button"
                  onClick={() => setIsSubscribeModalOpen(true)}
                  className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                    isSubscribed
                      ? 'bg-emerald-100/80 hover:bg-emerald-200/80 text-emerald-900 border border-emerald-300'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {isSubscribed ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Manage Your Subscription</span>
                    </>
                  ) : (
                    <>
                      <BellRing className="h-3.5 w-3.5" />
                      <span>Subscribe with Your Email</span>
                    </>
                  )}
                </button>
              </div>

              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Contact & Online Links
                </h2>
                
                <ul className="space-y-3.5 text-sm">
                  {formattedPhone && (
                    <li>
                      <a href={`tel:${truck.phone}`} className="flex items-center gap-3 text-slate-700 hover:text-indigo-600 transition-colors">
                        <div className="p-2 bg-white rounded-lg border border-slate-200 text-slate-600 shadow-2xs">
                          <Phone className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="text-[11px] block text-slate-400 font-medium">Phone</span>
                          <span className="font-semibold">{formattedPhone}</span>
                        </div>
                      </a>
                    </li>
                  )}

                  {websiteUrl && (
                    <li>
                      <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-slate-700 hover:text-indigo-600 transition-colors">
                        <div className="p-2 bg-white rounded-lg border border-slate-200 text-slate-600 shadow-2xs">
                          <Globe className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] block text-slate-400 font-medium">Official Website</span>
                          <span className="font-semibold truncate block">{websiteUrl.replace(/^https?:\/\//, '')}</span>
                        </div>
                      </a>
                    </li>
                  )}

                  {truck.instagram && (
                    <li>
                      <a 
                        href={`https://instagram.com/${truck.instagram.replace('@', '')}`} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="flex items-center gap-3 text-slate-700 hover:text-pink-600 transition-colors"
                      >
                        <div className="p-2 bg-white rounded-lg border border-slate-200 text-pink-600 shadow-2xs">
                          <Instagram className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="text-[11px] block text-slate-400 font-medium">Instagram</span>
                          <span className="font-semibold">@{truck.instagram.replace('@', '')}</span>
                        </div>
                      </a>
                    </li>
                  )}

                  {truck.email && (
                    <li>
                      <a href={`mailto:${truck.email}`} className="flex items-center gap-3 text-slate-700 hover:text-indigo-600 transition-colors">
                        <div className="p-2 bg-white rounded-lg border border-slate-200 text-slate-600 shadow-2xs">
                          <Mail className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] block text-slate-400 font-medium">Email Address</span>
                          <span className="font-semibold truncate block">{truck.email}</span>
                        </div>
                      </a>
                    </li>
                  )}

                  {!formattedPhone && !websiteUrl && !truck.instagram && !truck.email && (
                    <li className="text-xs text-slate-500 italic py-2">
                      No direct contact information provided yet.
                    </li>
                  )}
                </ul>

                {/* City Compliance Tag */}
                <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
                  <p className="font-semibold text-slate-700">Bellevue Food Truck Program</p>
                  <p className="text-[11px] leading-relaxed">
                    Operating in designated authorized parking zones across King County.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Menu Offerings Section */}
      <div id="menu" className="space-y-6 pt-4 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Menu &amp; Specialties</h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {menuItems.length} {menuItems.length === 1 ? 'Item' : 'Items'}
              </span>
              {(typeof window !== 'undefined' &&
                (window.location.hash === '#menu' ||
                  new URLSearchParams(window.location.search).get('qr_action') === 'menu')) && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Live QR Menu View</span>
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 mt-0.5">Explore freshly prepared dishes made on-board.</p>
          </div>

          {/* Category Filter Chips */}
          {menuCategories.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <button
                onClick={() => setSelectedCategory('All')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  selectedCategory === 'All'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                All ({menuItems.length})
              </button>
              {menuCategories.map(category => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === category
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          )}
        </div>

        {menuItems.length === 0 && !truck.menuPhoto ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 p-8 shadow-xs">
            <Utensils className="h-8 w-8 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-900">No Digital Menu Available Yet</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              This truck operator hasn't uploaded dishes yet. You can check their physical window menu at their next scheduled stop!
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Digital Menu Items Grid */}
            {filteredMenuItems.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredMenuItems.map(item => (
                  <div 
                    key={item.id} 
                    className={`flex gap-4 p-4 sm:p-5 bg-white rounded-2xl border transition-all duration-200 ${
                      item.isAvailable 
                        ? 'border-slate-200 shadow-xs hover:border-indigo-300 hover:shadow-sm' 
                        : 'border-slate-100 opacity-60 bg-slate-50'
                    }`}
                  >
                    {item.photo ? (
                      <img 
                        src={item.photo} 
                        alt={item.name} 
                        className="h-24 w-24 sm:h-28 sm:w-28 object-cover rounded-xl flex-shrink-0 border border-slate-100 shadow-2xs" 
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="h-24 w-24 sm:h-28 sm:w-28 bg-indigo-50/70 border border-indigo-100 rounded-xl flex-shrink-0 flex items-center justify-center text-indigo-400">
                        <Utensils className="h-8 w-8" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start gap-2">
                          <h3 className="text-base font-bold text-slate-900 leading-snug">
                            {item.name}
                          </h3>
                          <span className="text-sm font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-100 shrink-0">
                            ${item.price.toFixed(2)}
                          </span>
                        </div>

                        {item.category && (
                          <span className="inline-block text-[11px] font-medium text-slate-400 mt-0.5">
                            {item.category}
                          </span>
                        )}

                        <p className="text-xs sm:text-sm text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      {!item.isAvailable && (
                        <div className="mt-2">
                          <span className="inline-block px-2 py-0.5 bg-red-100 text-red-700 text-[11px] font-semibold rounded-md">
                            Sold Out Today
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Full Board Menu Photo Section with High-Res Zoom Lightbox */}
            {truck.menuPhoto && (
              <div className="pt-6 border-t border-slate-200/80">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-indigo-600" />
                      <span>Full Board Menu Photo</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Captured directly from the physical truck menu. Click the photo to zoom in with high detail.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsMenuPhotoOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 rounded-xl text-xs font-semibold shadow-2xs transition-colors self-start sm:self-auto"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                    <span>Zoom In Full Menu</span>
                  </button>
                </div>

                {/* Clickable High-Resolution Menu Preview Card */}
                <div 
                  onClick={() => setIsMenuPhotoOpen(true)}
                  className="relative group cursor-pointer bg-slate-900/5 hover:bg-slate-900/10 p-3 sm:p-4 rounded-2xl border border-slate-200 hover:border-indigo-400/80 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden"
                >
                  <div className="relative rounded-xl overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center min-h-[220px]">
                    <img 
                      src={truck.menuPhoto} 
                      alt={`${truck.name} Board Menu`} 
                      className="w-full max-h-[650px] object-contain rounded-xl group-hover:scale-[1.01] transition-transform duration-300" 
                      referrerPolicy="no-referrer"
                      style={{ imageRendering: 'auto' }}
                    />

                    {/* Hover & Floating Zoom Cue */}
                    <div className="absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 backdrop-blur-[1px] transition-opacity flex items-center justify-center">
                      <div className="px-4 py-2 bg-slate-900/90 text-white rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold border border-white/20 transform translate-y-2 group-hover:translate-y-0 transition-transform">
                        <ZoomIn className="h-4 w-4 text-indigo-400" />
                        <span>Click to open high-res zoom view</span>
                      </div>
                    </div>

                    <div className="absolute top-3 right-3 sm:hidden">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900/80 text-white text-[11px] font-semibold rounded-lg backdrop-blur-xs">
                        <ZoomIn className="h-3 w-3" />
                        Zoom
                      </span>
                    </div>
                  </div>
                </div>

                {/* Interactive High-Res Zoom Lightbox Modal */}
                <MenuPhotoModal
                  isOpen={isMenuPhotoOpen}
                  onClose={() => setIsMenuPhotoOpen(false)}
                  imageUrl={truck.menuPhoto}
                  truckName={truck.name}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Ratings & Verified Foodie Reviews Component */}
      {truck && (
        <TruckReviewsSection truck={truck} />
      )}

      {/* Interactive Food Truck Photo Lightbox Modal */}
      {bannerImage && (
        <MenuPhotoModal
          isOpen={isTruckPhotoOpen}
          onClose={() => setIsTruckPhotoOpen(false)}
          imageUrl={bannerImage}
          truckName={truck.name}
          title={`${truck.name} — Food Truck Vehicle`}
          subtitle="Inspect high-resolution truck photo, vehicle livery, and exterior setup"
        />
      )}

      {/* Subscribe to Automated Location Alerts Modal */}
      {truck && (
        <SubscribeModal
          isOpen={isSubscribeModalOpen}
          onClose={() => setIsSubscribeModalOpen(false)}
          truck={truck}
          onSubscriptionChange={(subscribed) => {
            setIsSubscribed(subscribed);
            setSubscriberCount(prev => subscribed ? prev + 1 : Math.max(0, prev - 1));
          }}
        />
      )}

      {/* Real-Time Food Truck Direct Chat Modal */}
      {truck && (
        <FoodTruckChatModal
          isOpen={isChatModalOpen}
          onClose={() => setIsChatModalOpen(false)}
          truck={truck}
          initialTab={chatInitialTab}
          allTrucks={allTrucks}
        />
      )}

      {/* Claim Ghost Truck Ownership Modal */}
      {truck && (
        <ClaimListingModal
          isOpen={isClaimModalOpen}
          onClose={() => setIsClaimModalOpen(false)}
          targetType="truck"
          targetId={truck.id}
          targetName={truck.name}
          targetCity={`${truck.city || truck.homeBaseCity || 'Seattle'}, ${truck.state || truck.homeBaseState || 'WA'}`}
        />
      )}

      {/* Collector Trading Card Check-In & 3D Reveal Modal */}
      {isCardCheckInModalOpen && truck && (
        <TruckCardCheckInModal
          truck={truck}
          serialNumber="#001"
          existingCard={collectedCard}
          userId={currentUser?.uid}
          onClose={() => setIsCardCheckInModalOpen(false)}
          onCardUpdated={(res) => {
            setCollectedCard(res.card);
          }}
        />
      )}
    </div>
  );
}
