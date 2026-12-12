import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  MapPin, 
  Calendar, 
  Utensils, 
  ChevronRight, 
  Phone, 
  Globe, 
  Instagram,
  Clock,
  Star,
  ShieldCheck,
  Flame,
  Sparkles,
  Tag,
  ExternalLink,
  Award,
  Edit2,
  Check,
  X
} from 'lucide-react';
import { Truck, Schedule, Location } from '../../types';
import { useAuth } from '../../firebase';
import { truckService } from '../../services/truckService';
import { FavoriteButton } from './FavoriteButton';
import { ShareButton } from '../common/ShareButton';
import { ClaimListingModal } from '../common/ClaimListingModal';
import { 
  getTruckCoverImage, 
  getTruckLogoImage, 
  getTruckProfileImage, 
  getTruckPromoGraphic 
} from '../../utils/defaultImages';

interface PublicTruckCardProps {
  truck: Truck;
  schedules?: Schedule[];
  locations?: Record<string, Location>;
  index?: number;
}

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

// Generate consistent synthetic or actual ratings based on truck properties
function getSocialRatings(truck: Truck) {
  const seed = (truck.id || truck.name || 'bellevue').split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  
  const googleRating = truck.googleRating || Number((4.7 + ((seed % 4) * 0.1)).toFixed(1));
  const googleReviews = truck.googleReviewCount || (85 + (seed % 140));
  
  const yelpRating = truck.yelpRating || Number((4.6 + (((seed + 3) % 4) * 0.1)).toFixed(1));
  const yelpReviews = truck.yelpReviewCount || (52 + ((seed * 3) % 95));
  
  // Promotional message
  const promoText = truck.promoBannerText || (
    seed % 3 === 0 
      ? '🔥 Daily Lunch Special: Combo + Drink' 
      : seed % 3 === 1 
      ? '🎉 Book Corporate Catering & Save 10%' 
      : '⭐ Chef Highlight: Signature House Recipe'
  );
  
  const promoBadge = truck.promotionalBadge || (
    seed % 2 === 0 ? 'Special Offer' : 'Chef’s Pick'
  );

  return {
    googleRating,
    googleReviews,
    yelpRating,
    yelpReviews,
    promoText,
    promoBadge
  };
}

export function PublicTruckCard({ truck, schedules = [], locations = {}, index = 0 }: PublicTruckCardProps) {
  const { currentUser, isSuperAdmin } = useAuth();
  const [logoError, setLogoError] = useState(false);
  const [profileImgError, setProfileImgError] = useState(false);
  const [promoImgError, setPromoImgError] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);

  const canEditOffer = Boolean(currentUser && (isSuperAdmin || currentUser.uid === truck.ownerId));
  const {
    googleRating,
    googleReviews,
    yelpRating,
    yelpReviews,
    promoText: defaultPromoText,
    promoBadge: defaultPromoBadge
  } = getSocialRatings(truck);

  const [isEditingOffer, setIsEditingOffer] = useState(false);
  const [localPromoBadge, setLocalPromoBadge] = useState(truck.promotionalBadge || defaultPromoBadge);
  const [localPromoText, setLocalPromoText] = useState(truck.promoBannerText || defaultPromoText);
  const [localOffersEnabled, setLocalOffersEnabled] = useState(truck.specialOffersEnabled !== false);
  const [savingOffer, setSavingOffer] = useState(false);

  const displayPromoBadge = localPromoBadge || defaultPromoBadge;
  const displayPromoText = localPromoText || defaultPromoText;

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!truck.id) return;
    setSavingOffer(true);
    try {
      await truckService.updateTruck(truck.id, {
        promotionalBadge: localPromoBadge.trim(),
        promoBannerText: localPromoText.trim(),
        specialOffersEnabled: localOffersEnabled
      });
      setIsEditingOffer(false);
    } catch (err) {
      console.error('Failed to save special offer:', err);
    } finally {
      setSavingOffer(false);
    }
  };

  const isGhostListing = Boolean(truck.isGhost || truck.ownerId === 'GHOST_UNCLAIMED');
  const isClaimPending = truck.verificationStatus === 'claim_pending';

  // Find upcoming stop
  const todayStr = new Date().toISOString().split('T')[0];
  const upcomingSchedules = schedules
    .filter(s => s.truckId === truck.id && s.date >= todayStr)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

  const nextStop = upcomingSchedules[0];
  const nextLocation = nextStop ? locations[nextStop.locationId] : null;

  // Primary Profile Image & Media Fallbacks with storage cache-busting
  const primaryProfileImage = !profileImgError
    ? getTruckProfileImage(truck)
    : getTruckCoverImage(null);

  const displayLogo = !logoError
    ? getTruckLogoImage(truck)
    : getTruckLogoImage(null);
  const hasLogo = Boolean(displayLogo);

  // Secondary Promotional Graphic
  const promoGraphic = (!promoImgError && truck.promoGraphic)
    ? truck.promoGraphic
    : getTruckPromoGraphic(truck);

  const formattedPhone = formatPhoneNumber(truck.phone);
  const websiteUrl = normalizeUrl(truck.website || truck.socialMedia);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.35,
        delay: Math.min(index * 0.05, 0.3),
        ease: [0.21, 0.47, 0.32, 0.98]
      }}
      whileHover={{ y: -4 }}
      className="h-full flex flex-col"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-stone-200/90 dark:border-slate-800 shadow-xs hover:shadow-xl hover:border-amber-400/60 transition-all duration-300 overflow-hidden flex flex-col justify-between group h-full">
        <div>
          {/* ========================================================= */}
          {/* 1. PRIMARY PROFILE IMAGE / HERO BANNER */}
          {/* ========================================================= */}
          <div className="relative h-44 sm:h-48 bg-slate-900 overflow-hidden">
            {/* Background Primary Profile Photo */}
            <img
              src={primaryProfileImage}
              alt={`${truck.name} primary profile`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-all duration-700 ease-out"
              onError={() => setProfileImgError(true)}
              referrerPolicy="no-referrer"
            />
            
            {/* Strong bottom gradient scrim so white truck title & cuisine text always stay high-contrast */}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/15 pointer-events-none" />

            {/* Top Left: Favorite & Share Buttons */}
            <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
              <FavoriteButton truckId={truck.id} variant="card-badge" />
              <ShareButton
                title={`${truck.name} - Bellevue Food Trucks`}
                text={`Check out ${truck.name} on Bellevue Food Trucks directory!`}
                url={`${window.location.origin}/trucks/${truck.id}`}
                variant="badge"
              />
            </div>

            {/* Top Right: Live Status & Price Badges */}
            <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
              {nextStop ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/95 text-white shadow-md backdrop-blur-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  Scheduled Stop
                </span>
              ) : !isGhostListing ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-900/85 text-amber-300 backdrop-blur-xs border border-amber-400/30 shadow-md">
                  <ShieldCheck className="h-3 w-3 text-amber-400" />
                  Verified Partner
                </span>
              ) : null}
              {truck.priceCategory && (
                <span className="px-2 py-1 rounded-full text-[11px] font-bold bg-black/70 text-white backdrop-blur-xs border border-white/20">
                  {truck.priceCategory}
                </span>
              )}
            </div>

            {/* Bottom Floating Identity: Logo and Cuisine Badge on Hero */}
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between z-10">
              <div className="flex items-end gap-3 min-w-0">
                {/* Logo Badge */}
                <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl bg-white p-1 shadow-lg border-2 border-white/90 overflow-hidden flex-shrink-0 group-hover:ring-2 ring-amber-400 transition-all">
                  {hasLogo ? (
                    <img
                      src={displayLogo}
                      alt={`${truck.name} logo`}
                      className="w-full h-full object-cover rounded-xl"
                      onError={() => setLogoError(true)}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex flex-col items-center justify-center text-white">
                      <span className="text-xl font-black">{truck.name?.charAt(0) || 'T'}</span>
                    </div>
                  )}
                </div>

                {/* Truck Name on Hero Overlay */}
                <div className="min-w-0 pb-0.5">
                  <h3 className="text-lg sm:text-xl font-black text-white tracking-tight truncate drop-shadow-md group-hover:text-amber-300 transition-colors">
                    {truck.name}
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs text-slate-200">
                    <span className="font-semibold text-amber-300">{truck.cuisine || 'Street Food'}</span>
                    {truck.cuisine && <span className="text-slate-400">•</span>}
                    <span className="text-slate-300">
                      {truck.city || truck.homeBaseCity || 'Bellevue'}, {truck.state || truck.homeBaseState || 'WA'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 2. SECONDARY PROMOTIONAL BANNER STRIP (SHOWN WHEN ENABLED) */}
          {/* ========================================================= */}
          {(localOffersEnabled || isEditingOffer) && (
            <div className="relative overflow-hidden bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white px-4 py-2 text-xs shadow-inner">
              {/* Subtle Graphic Texture in Background */}
              <div className="absolute inset-0 opacity-15 overflow-hidden pointer-events-none">
                <img
                  src={promoGraphic}
                  alt="Promo Graphic"
                  className="w-full h-full object-cover filter saturate-150"
                  onError={() => setPromoImgError(true)}
                  referrerPolicy="no-referrer"
                />
              </div>
              
              {!isEditingOffer ? (
                <div className="relative z-10 flex items-center justify-between gap-2">
                  {/* Left Content: Promo Badge & Message */}
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/20 backdrop-blur-xs text-[10px] font-extrabold uppercase tracking-wide text-white flex-shrink-0 border border-white/25">
                      <Sparkles className="w-2.5 h-2.5 text-amber-200" />
                      {displayPromoBadge}
                    </span>
                    <span className="font-bold truncate text-[11px] sm:text-xs text-amber-50">
                      {displayPromoText}
                    </span>
                  </div>

                  {/* Right Tag Icon & Inline Edit Button for Owner/Admin */}
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-100 flex-shrink-0">
                    {canEditOffer && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsEditingOffer(true);
                        }}
                        title="Edit Special Offer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/25 hover:bg-black/40 text-white text-[10px] font-bold border border-white/25 transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                        Edit Offer
                      </button>
                    )}
                    <Tag className="w-3.5 h-3.5 text-amber-200" />
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveOffer} className="relative z-10 space-y-2 py-1" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-100">
                      Edit Special Offer Banner
                    </span>
                    <Link
                      to={`/portal/truck/${truck.id}?tab=special-offers`}
                      className="text-[10px] font-semibold underline text-white hover:text-amber-100"
                    >
                      Open Special Offers in Dashboard →
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      value={localPromoBadge}
                      onChange={(e) => setLocalPromoBadge(e.target.value)}
                      placeholder="Badge (e.g. Special Offer)"
                      className="px-2 py-1 rounded bg-white text-slate-900 text-xs font-bold border border-amber-300 focus:outline-none focus:ring-2 focus:ring-white"
                    />
                    <input
                      type="text"
                      value={localPromoText}
                      onChange={(e) => setLocalPromoText(e.target.value)}
                      placeholder="Offer text (e.g. 🔥 Daily Lunch Special)"
                      className="sm:col-span-2 px-2 py-1 rounded bg-white text-slate-900 text-xs font-medium border border-amber-300 focus:outline-none focus:ring-2 focus:ring-white"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={localOffersEnabled}
                        onChange={(e) => setLocalOffersEnabled(e.target.checked)}
                        className="rounded border-white/40 text-amber-600 focus:ring-white"
                      />
                      <span>Show Special Offer Banner</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLocalPromoBadge(truck.promotionalBadge || defaultPromoBadge);
                          setLocalPromoText(truck.promoBannerText || defaultPromoText);
                          setLocalOffersEnabled(truck.specialOffersEnabled !== false);
                          setIsEditingOffer(false);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-black/25 hover:bg-black/40 text-white text-[10px] font-bold transition-colors"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingOffer}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-orange-700 hover:bg-amber-50 text-[10px] font-extrabold shadow-xs transition-colors disabled:opacity-50"
                      >
                        <Check className="w-3 h-3" />
                        {savingOffer ? 'Saving...' : 'Save Offer'}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* 3. STRUCTURED SOCIAL PROOF: GOOGLE REVIEWS & YELP SECTIONS */}
          {/* ========================================================= */}
          <div className="bg-slate-50 border-b border-slate-200/80 px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span className="font-extrabold text-slate-900 text-xs">
                {truck.rating ? truck.rating.toFixed(1) : '5.0'}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                ({truck.reviewCount || 0} foodie {truck.reviewCount === 1 ? 'review' : 'reviews'})
              </span>
            </div>
            {isGhostListing ? (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-slate-500 font-medium">
                  {isClaimPending ? 'Community Listed · Claim Pending' : 'Community Listed · Unverified'}
                </span>
                {!isClaimPending && (
                  <>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setClaimModalOpen(true);
                      }}
                      className="font-bold text-amber-700 hover:text-amber-800 hover:underline cursor-pointer"
                    >
                      Claim Listing
                    </button>
                  </>
                )}
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-emerald-700">
                Verified Partner
              </span>
            )}
          </div>


          {/* ========================================================= */}
          {/* 4. MAIN CONTENT & OPERATIONAL DETAILS */}
          {/* ========================================================= */}
          <div className="px-4 sm:px-5 pt-3.5 pb-4 space-y-3">
            {/* Description */}
            <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed font-normal">
              {truck.description || 'Visit our truck profile to explore freshly prepared specialty dishes, daily schedules, and location stops.'}
            </p>

            {/* Next Scheduled Stop Highlight Box */}
            <div className="bg-slate-50/90 p-2.5 rounded-xl border border-slate-200/70 flex items-start gap-2.5">
              <div className="p-1.5 bg-amber-100/80 text-amber-800 rounded-lg flex-shrink-0 mt-0.5">
                <MapPin className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">Next Stop</span>
                {nextStop && nextLocation ? (
                  <div className="mt-0.5 space-y-0.5">
                    <p className="font-bold text-slate-900 truncate text-xs">
                      {nextLocation.name}
                    </p>
                    <p className="text-slate-500 truncate flex items-center gap-1.5 text-[11px]">
                      <Calendar className="h-3 w-3 inline text-slate-400" />
                      <span>{new Date(nextStop.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                      <span>•</span>
                      <Clock className="h-3 w-3 inline text-slate-400" />
                      <span>{nextStop.startTime} - {nextStop.endTime}</span>
                    </p>
                  </div>
                ) : (
                  <p className="text-slate-500 mt-0.5 italic text-[11px]">
                    No upcoming stops scheduled this week
                  </p>
                )}
              </div>
            </div>

            {/* Quick Contact & Social Handles */}
            {(formattedPhone || websiteUrl || truck.instagram) && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-0.5">
                {formattedPhone && (
                  <div className="inline-flex items-center gap-1 text-slate-600 font-medium">
                    <Phone className="h-3 w-3 text-slate-400" />
                    <span className="text-[11px]">{formattedPhone}</span>
                  </div>
                )}
                {websiteUrl && (
                  <span className="inline-flex items-center gap-1 text-slate-500 truncate max-w-[140px]">
                    <Globe className="h-3 w-3 text-slate-400 flex-shrink-0" />
                    <span className="truncate text-[11px]">{websiteUrl.replace(/^https?:\/\//, '')}</span>
                  </span>
                )}
                {truck.instagram && (
                  <span className="inline-flex items-center gap-1 text-pink-600">
                    <Instagram className="h-3 w-3 flex-shrink-0" />
                    <span className="text-[11px]">@{truck.instagram.replace('@', '')}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ========================================================= */}
        {/* 5. CARD ACTION FOOTER */}
        {/* ========================================================= */}
        <Link
          to={`/trucks/${truck.id}`}
          className="bg-slate-50/90 hover:bg-amber-500 hover:text-white px-4 sm:px-5 py-3 border-t border-slate-200/80 flex items-center justify-between text-xs transition-colors duration-200 group/btn"
        >
          <span className="font-bold text-slate-800 group-hover/btn:text-white inline-flex items-center gap-1.5 transition-colors">
            <Utensils className="h-3.5 w-3.5 text-amber-600 group-hover/btn:text-white" />
            <span>View Profile & Full Menu</span>
          </span>
          <div className="p-1 rounded-lg text-slate-400 group-hover/btn:text-white group-hover/btn:translate-x-1 transition-all">
            <ChevronRight className="h-4 w-4" />
          </div>
        </Link>
      </div>

      {claimModalOpen && (
        <ClaimListingModal
          isOpen={claimModalOpen}
          onClose={() => setClaimModalOpen(false)}
          targetType="truck"
          targetId={truck.id}
          targetName={truck.name}
          targetCity={`${truck.city || truck.homeBaseCity || 'Seattle'}, ${truck.state || truck.homeBaseState || 'WA'}`}
        />
      )}
    </motion.div>
  );
}
