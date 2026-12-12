import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Trophy,
  Star,
  MapPin,
  Lock,
  CheckCircle2,
  RotateCw,
  Plus,
  Search,
  Gift,
  Copy,
  Check,
  X,
  Utensils,
  Calendar,
  Award,
  Zap,
  ChevronRight,
  Layers,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { Truck, Schedule, Location } from '../../types';
import {
  FoodieTradingCard,
  TradingCardRarity,
  RARITY_METADATA,
  CollectorCuisineSet,
  CheckInResult,
  TruckCardTemplateOverride,
  tradingCardService,
  formatCollectorSerial,
  getSignatureDishSuggestion,
  getCachedTruckTemplates
} from '../../services/tradingCardService';
import {
  getTruckCoverImage,
  getTruckLogoImage,
  getTruckProfileImage
} from '../../utils/defaultImages';

interface TradingCard3DItemProps {
  truck: Truck;
  serialNumber: string;
  collectedCard?: FoodieTradingCard;
  todayLocationName?: string | null;
  templateOverride?: TruckCardTemplateOverride;
  onOpenCheckIn: (truck: Truck, serialNumber: string) => void;
}

export function TradingCard3DItem({
  truck,
  serialNumber,
  collectedCard,
  todayLocationName,
  templateOverride,
  onOpenCheckIn
}: TradingCard3DItemProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [tilt, setTilt] = useState<{ rotateX: number; rotateY: number; glareX: number; glareY: number }>({
    rotateX: 0,
    rotateY: 0,
    glareX: 50,
    glareY: 50
  });
  const [imgError, setImgError] = useState(false);

  const cachedTemplates = getCachedTruckTemplates();
  const activeTemplate = templateOverride || cachedTemplates[truck.id];

  const rarity: TradingCardRarity = collectedCard?.rarity || activeTemplate?.guaranteedMinRarity || 'bronze';
  const rarityMeta = RARITY_METADATA[rarity];
  const signatureDish =
    activeTemplate?.signatureDishOverride ||
    collectedCard?.favoriteDish ||
    getSignatureDishSuggestion(truck);
  const effectiveSerial =
    activeTemplate?.customSerialNumber || collectedCard?.serialNumber || serialNumber;
  const primaryImageUrl = imgError
    ? getTruckCoverImage(truck)
    : activeTemplate?.customCardArtUrl || getTruckProfileImage(truck);
  const editionBadge = activeTemplate?.editionBadge || '';
  const xpMultiplier = activeTemplate?.xpMultiplier || 1;
  const homeCity = truck.homeBaseCity || truck.city || 'Bellevue, WA';
  const ratingDisplay = truck.rating ? Number(truck.rating).toFixed(1) : '4.9';
  const reviewCountDisplay = truck.reviewCount || 18;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const rotateX = ((y - centerY) / centerY) * -7;
    const rotateY = ((x - centerX) / centerX) * 7;
    const glareX = Math.round((x / rect.width) * 100);
    const glareY = Math.round((y / rect.height) * 100);

    setTilt({ rotateX, rotateY, glareX, glareY });
  };

  const handleMouseLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 });
  };

  // Locked Mystery Silhouette Card for unvisited trucks
  if (!collectedCard) {
    return (
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: `perspective(1100px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`
        }}
        className="group relative rounded-3xl p-[2px] bg-gradient-to-b from-slate-300 via-slate-400 to-slate-300 dark:from-slate-700 dark:via-slate-800 dark:to-slate-900 shadow-sm hover:shadow-xl transition-transform duration-150 ease-out select-none"
      >
        <div className="h-full rounded-[22px] bg-slate-900 text-white p-4 flex flex-col justify-between space-y-3.5 relative overflow-hidden">
          {/* Top Collector Slot Bar */}
          <div className="flex items-center justify-between gap-2 relative z-10">
            <span className="font-mono tabular-nums text-xs font-bold text-slate-400">
              {serialNumber} · UNCOLLECTED
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
              <Lock className="w-3 h-3 text-amber-400" />
              <span>Mystery Card</span>
            </span>
          </div>

          {/* Silhouette Art Frame */}
          <div className="relative h-44 rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
            <img
              src={imgError ? getTruckCoverImage(truck) : getTruckProfileImage(truck)}
              alt={`${truck.name} mystery silhouette`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover filter brightness-[0.22] contrast-150 saturate-0 blur-[1px] group-hover:brightness-[0.35] transition-all duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center space-y-1.5">
              <div className="w-11 h-11 rounded-2xl bg-slate-900/90 border border-slate-700 flex items-center justify-center text-amber-400 shadow-md">
                <Lock className="w-5 h-5" />
              </div>
              <p className="text-sm font-black text-white tracking-tight line-clamp-1">
                {truck.name}
              </p>
              <p className="text-[11px] text-slate-300">
                {truck.cuisine || 'Street Food'} · {homeCity}
              </p>
            </div>

            {todayLocationName && (
              <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-emerald-950/90 border border-emerald-500/40 text-emerald-200 px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1.5 truncate">
                <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate">Active Today: {todayLocationName}</span>
              </div>
            )}
          </div>

          {/* Clues & Signature Dish Preview */}
          <div className="space-y-1.5 bg-slate-950/70 p-3 rounded-xl border border-slate-800/90 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span>Signature Move</span>
              <span className="font-mono tabular-nums text-amber-400 font-bold">+25 XP on Unlock</span>
            </div>
            <p className="text-slate-200 font-semibold truncate">{signatureDish}</p>
          </div>

          {/* Unlock Actions */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenCheckIn(truck, serialNumber)}
              className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Check In & Collect</span>
            </button>
            <Link
              to={`/trucks/${truck.id}`}
              className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              title="View Food Truck Profile"
            >
              Profile
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Collected 3D Holographic Flip Card
  const visitsToNextTier = rarityMeta.nextRarityMinVisits
    ? Math.max(0, rarityMeta.nextRarityMinVisits - collectedCard.visitCount)
    : 0;
  const nextTierProgressPercent = rarityMeta.nextRarityMinVisits
    ? Math.min(100, Math.round((collectedCard.visitCount / rarityMeta.nextRarityMinVisits) * 100))
    : 100;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="group relative h-[440px] select-none [perspective:1200px]"
    >
      <div
        style={{
          transform: `rotateX(${isFlipped ? 0 : tilt.rotateX}deg) rotateY(${
            isFlipped ? 180 : tilt.rotateY
          }deg)`
        }}
        className="relative w-full h-full transition-transform duration-300 ease-out [transform-style:preserve-3d]"
      >
        {/* =============================================================== */}
        {/* CARD FRONT: HOLOGRAPHIC COLLECTOR EDITION                       */}
        {/* =============================================================== */}
        <div
          className={`absolute inset-0 w-full h-full rounded-3xl p-[3px] bg-gradient-to-br ${rarityMeta.borderGradient} shadow-lg [backface-visibility:hidden] overflow-hidden`}
        >
          <div
            className={`relative w-full h-full rounded-[21px] bg-gradient-to-b ${rarityMeta.headerBg} text-white p-4 flex flex-col justify-between overflow-hidden`}
          >
            {/* Dynamic Holographic Foil Glare Layer */}
            <div
              style={{
                background: `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,255,255,0.22), transparent 60%)`
              }}
              className="absolute inset-0 pointer-events-none z-10 transition-opacity duration-150"
            />
            <div
              className={`absolute -inset-24 bg-gradient-to-tr ${rarityMeta.foilSheen} rotate-12 pointer-events-none opacity-60 group-hover:opacity-95 transition-opacity`}
            />

            {/* Top Collector Serial & Rarity Tier Header */}
            <div className="relative z-20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono tabular-nums text-xs font-black tracking-wider text-white/90">
                  {effectiveSerial}
                </span>
                <span aria-hidden="true" className="text-white/40">·</span>
                <span className={`text-xs font-extrabold truncate ${rarityMeta.accentText}`}>
                  {rarityMeta.label}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {editionBadge && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-200 border border-amber-300/30 whitespace-nowrap">
                    {editionBadge}
                  </span>
                )}
                <span className="font-mono tabular-nums text-[11px] font-black px-2 py-0.5 rounded-md bg-black/50 text-white border border-white/15 whitespace-nowrap">
                  {collectedCard.visitCount} {collectedCard.visitCount === 1 ? 'Visit' : 'Visits'}
                </span>
              </div>
            </div>

            {/* Truck Artwork Frame */}
            <div
              onClick={() => setIsFlipped(true)}
              title="Click to flip card and inspect visit history"
              className="relative z-20 h-44 rounded-2xl overflow-hidden border border-white/20 bg-slate-950 cursor-pointer group/art"
            >
              <img
                src={primaryImageUrl}
                alt={truck.name}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover group-hover/art:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

              {/* Top Left Cuisine Tag */}
              <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-white bg-black/65 backdrop-blur-xs px-2.5 py-0.5 rounded-lg border border-white/15 truncate">
                  {truck.cuisine || 'Artisan Street Food'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {xpMultiplier > 1 && (
                    <span className="font-mono tabular-nums text-[10px] font-black text-emerald-300 bg-emerald-950/80 px-1.5 py-0.5 rounded-md border border-emerald-400/30">
                      {xpMultiplier}x XP
                    </span>
                  )}
                  <span className="font-mono tabular-nums text-[11px] font-black text-amber-300 bg-black/65 backdrop-blur-xs px-2 py-0.5 rounded-lg border border-amber-400/30 flex items-center gap-1">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    <span>{ratingDisplay}</span>
                  </span>
                </div>
              </div>

              {/* Bottom Truck Title & Logo */}
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-base font-black text-white leading-tight truncate">
                    {truck.name}
                  </h4>
                  <p className="text-[11px] text-slate-300 truncate">
                    {homeCity} · {reviewCountDisplay} reviews
                  </p>
                </div>
                <img
                  src={getTruckLogoImage(truck)}
                  alt={`${truck.name} emblem`}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-cover border border-white/60 bg-slate-900 shrink-0"
                />
              </div>
            </div>

            {/* Card Stats & Signature Dish Move */}
            <div className="relative z-20 bg-black/45 backdrop-blur-xs rounded-2xl p-3 border border-white/15 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span className="font-semibold flex items-center gap-1">
                  <Utensils className="w-3 h-3 text-amber-400" />
                  <span>Signature Dish</span>
                </span>
                <span className={`font-mono tabular-nums font-bold ${rarityMeta.accentText}`}>
                  {rarityMeta.perkDiscountPercent}% Perk Active
                </span>
              </div>
              <p className="text-xs font-extrabold text-white truncate">
                {signatureDish}
              </p>
              <div className="flex items-center justify-between text-[10px] text-slate-300 pt-1 border-t border-white/10 font-mono tabular-nums">
                <span>Last Check-In: {new Date(collectedCard.lastVisitedAt).toLocaleDateString()}</span>
                <span>
                  {rarityMeta.nextRarity
                    ? `${visitsToNextTier} more to ${RARITY_METADATA[rarityMeta.nextRarity].shortLabel}`
                    : 'MAX MYTHIC TIER'}
                </span>
              </div>
            </div>

            {/* Bottom Interactive Controls */}
            <div className="relative z-20 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenCheckIn(truck, collectedCard.serialNumber || serialNumber)}
                className="flex-1 py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Visit (+15 XP)</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFlipped(true)}
                className="py-2 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title="Flip card to view visit history and perks"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
            </div>
          </div>
        </div>

        {/* =============================================================== */}
        {/* CARD BACK: VISIT LEDGER, PERK VOUCHER & RARITY PROGRESS         */}
        {/* =============================================================== */}
        <div
          className={`absolute inset-0 w-full h-full rounded-3xl p-[3px] bg-gradient-to-br ${rarityMeta.borderGradient} shadow-xl [backface-visibility:hidden] [transform:rotateY(180deg)] overflow-hidden`}
        >
          <div className="w-full h-full rounded-[21px] bg-slate-950 text-white p-4 flex flex-col justify-between space-y-3 overflow-hidden">
            {/* Top Back Header */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="min-w-0">
                <p className="font-mono tabular-nums text-[10px] text-slate-400">
                  {collectedCard.serialNumber || serialNumber} · COLLECTOR LEDGER
                </p>
                <h4 className="text-sm font-black text-white truncate">{truck.name}</h4>
              </div>
              <button
                type="button"
                onClick={() => setIsFlipped(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCw className="w-3 h-3" />
                <span>Front</span>
              </button>
            </div>

            {/* Rarity Upgrade Progress Box */}
            <div className="bg-slate-900 rounded-xl p-3 border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-black ${rarityMeta.accentText}`}>
                  {rarityMeta.label} Tier
                </span>
                <span className="font-mono tabular-nums text-slate-300 font-bold">
                  {collectedCard.visitCount} Total {collectedCard.visitCount === 1 ? 'Visit' : 'Visits'}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${rarityMeta.borderGradient}`}
                  style={{ width: `${nextTierProgressPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                {rarityMeta.nextRarity
                  ? `Log ${visitsToNextTier} more visit${visitsToNextTier > 1 ? 's' : ''} to upgrade this card to ${RARITY_METADATA[rarityMeta.nextRarity].label}.`
                  : 'Maximum Mythic Diamond rarity unlocked!'}
              </p>
            </div>

            {/* Unlocked Card Holder Perk */}
            <div className="bg-emerald-950/50 border border-emerald-500/30 rounded-xl p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-emerald-300 flex items-center gap-1">
                  <Gift className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Cardholder Window Perk</span>
                </span>
                <span className="font-mono tabular-nums font-black text-emerald-200 bg-emerald-900/80 px-2 py-0.5 rounded">
                  {rarityMeta.voucherPrefix}-{truck.id.slice(0, 4).toUpperCase()}
                </span>
              </div>
              <p className="text-[11px] text-slate-200">{rarityMeta.perkDescription}</p>
            </div>

            {/* Visit Log History */}
            <div className="flex-1 min-h-0 flex flex-col space-y-1.5">
              <span className="text-[11px] font-bold text-slate-400">
                Recent Check-In History ({collectedCard.visitHistory?.length || 1})
              </span>
              <div className="space-y-1.5 overflow-y-auto pr-1 max-h-28">
                {(collectedCard.visitHistory || []).map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-lg bg-slate-900/90 border border-slate-800/80 text-[11px] flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-200 truncate">
                        {entry.dishOrdered || signatureDish}
                      </p>
                      {entry.note && (
                        <p className="text-slate-400 italic truncate">"{entry.note}"</p>
                      )}
                    </div>
                    <span className="font-mono tabular-nums text-[10px] text-slate-400 shrink-0">
                      {new Date(entry.date).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center gap-2 pt-1 border-t border-slate-800">
              <button
                type="button"
                onClick={() => onOpenCheckIn(truck, collectedCard.serialNumber || serialNumber)}
                className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                + Log Another Visit
              </button>
              <Link
                to={`/trucks/${truck.id}`}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                View Truck
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface TruckCardCheckInModalProps {
  truck: Truck | null;
  serialNumber?: string;
  existingCard?: FoodieTradingCard;
  userId?: string | null;
  onClose: () => void;
  onCardUpdated: (result: CheckInResult) => void;
}

export function TruckCardCheckInModal({
  truck,
  serialNumber = '#001',
  existingCard,
  userId,
  onClose,
  onCardUpdated
}: TruckCardCheckInModalProps) {
  const [dishOrdered, setDishOrdered] = useState<string>(
    existingCard?.favoriteDish || (truck ? getSignatureDishSuggestion(truck) : '')
  );
  const [visitNote, setVisitNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [revealResult, setRevealResult] = useState<CheckInResult | null>(null);

  if (!truck) return null;

  const suggestedDish = getSignatureDishSuggestion(truck);
  const quickDishSuggestions = Array.from(
    new Set([
      suggestedDish,
      existingCard?.favoriteDish,
      `Chef's Special at ${truck.name}`,
      'Combo Platter & Drink'
    ].filter(Boolean) as string[])
  );

  const handleConfirmCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const result = await tradingCardService.checkInAndCollectCard({
        userId,
        truck,
        serialNumber,
        dishOrdered: dishOrdered.trim() || suggestedDish,
        note: visitNote.trim()
      });
      setRevealResult(result);
      onCardUpdated(result);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to record check-in right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const rarityMeta = revealResult ? RARITY_METADATA[revealResult.card.rarity] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-5 max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {!revealResult ? (
          <form onSubmit={handleConfirmCheckIn} className="space-y-5">
            <div className="flex items-center gap-3.5">
              <img
                src={getTruckLogoImage(truck)}
                alt={truck.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div>
                <span className="font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400">
                  {existingCard
                    ? `REPEAT VISIT CHECK-IN · VISIT #${existingCard.visitCount + 1}`
                    : `UNLOCK COLLECTOR CARD ${serialNumber}`}
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  {truck.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {existingCard
                    ? 'Log your repeat visit to earn +15 Foodie XP and progress toward the next holographic rarity tier.'
                    : 'Check in at this food truck to mint its 3D collector trading card and earn +25 Foodie XP!'}
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                What did you order (or Signature Dish memory)?
              </label>
              <input
                type="text"
                maxLength={120}
                value={dishOrdered}
                onChange={(e) => setDishOrdered(e.target.value)}
                placeholder={suggestedDish}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {quickDishSuggestions.map((dish) => (
                  <button
                    key={dish}
                    type="button"
                    onClick={() => setDishOrdered(dish)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      dishOrdered === dish
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {dish}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Personal Tasting Note (Optional)
              </label>
              <textarea
                rows={2}
                maxLength={280}
                value={visitNote}
                onChange={(e) => setVisitNote(e.target.value)}
                placeholder="e.g., Crispy edges, awesome salsa verde, quick lunch window..."
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="space-y-0.5">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">
                  Check-In Collector Reward
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {existingCard
                    ? `Current Rarity: ${RARITY_METADATA[existingCard.rarity].label}`
                    : 'Unlocks Street Bronze Foil Card + 5% Window Perk'}
                </span>
              </div>
              <span className="font-mono tabular-nums text-sm font-black text-amber-600 dark:text-amber-400">
                +{existingCard ? 15 : 25} XP
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-black shadow-md transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Minting Card...'
                    : existingCard
                    ? 'Confirm Visit & Upgrade'
                    : 'Unlock Trading Card'}
                </span>
              </button>
            </div>
          </form>
        ) : (
          /* Celebratory 3D Card Unlock / Upgrade Reveal Screen */
          <div className="space-y-5 text-center animate-in fade-in">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-amber-600 dark:text-amber-400">
                <Sparkles className="w-4 h-4" />
                <span>
                  {revealResult.isNewUnlock
                    ? 'NEW TRADING CARD UNLOCKED!'
                    : revealResult.didUpgradeRarity
                    ? `RARITY UPGRADED TO ${rarityMeta?.label.toUpperCase()}!`
                    : 'VISIT LOGGED & CARD UPDATED!'}
                </span>
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                {truck.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Earned +{revealResult.xpEarned} Foodie XP · Visit #{revealResult.card.visitCount} · {rarityMeta?.label}
              </p>
            </div>

            <div className="max-w-xs mx-auto text-left">
              <TradingCard3DItem
                truck={truck}
                serialNumber={revealResult.card.serialNumber}
                collectedCard={revealResult.card}
                onOpenCheckIn={() => {}}
              />
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs sm:text-sm font-black shadow-md hover:opacity-90 transition-opacity cursor-pointer"
              >
                Done & Return to Vault
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface FoodTruckTradingCardVaultProps {
  trucks: Truck[];
  schedules: Schedule[];
  locationsMap: Record<string, Location>;
  userId?: string | null;
  collectedCardsMap: Record<string, FoodieTradingCard>;
  onCardCollected: (result: CheckInResult) => void;
}

export function FoodTruckTradingCardVault({
  trucks,
  schedules,
  locationsMap,
  userId,
  collectedCardsMap,
  onCardCollected
}: FoodTruckTradingCardVaultProps) {
  const [filterMode, setFilterMode] = useState<
    'all' | 'collected' | 'locked' | 'bronze' | 'silver' | 'gold' | 'diamond'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCheckInTruck, setActiveCheckInTruck] = useState<{
    truck: Truck;
    serialNumber: string;
  } | null>(null);
  const [selectedSetModal, setSelectedSetModal] = useState<CollectorCuisineSet | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const collectedCardsList = useMemo(() => Object.values(collectedCardsMap), [collectedCardsMap]);
  const totalCollectedCount = collectedCardsList.length;
  const totalFleetCount = trucks.length;
  const totalVisitsLogged = useMemo(
    () => collectedCardsList.reduce((acc, c) => acc + (c.visitCount || 1), 0),
    [collectedCardsList]
  );
  const cardXP = useMemo(
    () => tradingCardService.calculateCardCollectionXP(collectedCardsMap),
    [collectedCardsMap]
  );

  // Evaluate themed cuisine sets
  const cuisineSets = useMemo(
    () => tradingCardService.evaluateCuisineSets(trucks, collectedCardsMap),
    [trucks, collectedCardsMap]
  );
  const completedSetsCount = useMemo(
    () => cuisineSets.filter((s) => s.isCompleted).length,
    [cuisineSets]
  );

  // Map today's active schedule location per truck
  const todayLocationsByTruck = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const map: Record<string, string> = {};
    schedules.forEach((s) => {
      if (s.date === today && locationsMap[s.locationId]) {
        map[s.truckId] = locationsMap[s.locationId].name;
      }
    });
    return map;
  }, [schedules, locationsMap]);

  // Enrich trucks with deterministic collector serial numbers (#001, #002...)
  const catalogItems = useMemo(() => {
    const sorted = [...trucks].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return sorted.map((truck, idx) => {
      const serialNumber = formatCollectorSerial(idx, truck.id);
      const collectedCard = collectedCardsMap[truck.id];
      return {
        truck,
        serialNumber,
        collectedCard
      };
    });
  }, [trucks, collectedCardsMap]);

  // Filter catalog items based on active filter tab and search query
  const filteredCatalog = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return catalogItems.filter(({ truck, serialNumber, collectedCard }) => {
      if (filterMode === 'collected' && !collectedCard) return false;
      if (filterMode === 'locked' && collectedCard) return false;
      if (
        (filterMode === 'bronze' ||
          filterMode === 'silver' ||
          filterMode === 'gold' ||
          filterMode === 'diamond') &&
        collectedCard?.rarity !== filterMode
      ) {
        return false;
      }

      if (!q) return true;
      return (
        truck.name.toLowerCase().includes(q) ||
        (truck.cuisine && truck.cuisine.toLowerCase().includes(q)) ||
        serialNumber.toLowerCase().includes(q) ||
        (collectedCard?.favoriteDish && collectedCard.favoriteDish.toLowerCase().includes(q))
      );
    });
  }, [catalogItems, filterMode, searchQuery]);

  const handleCopyVoucher = (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  return (
    <div className="space-y-8">
      {/* =================================================================== */}
      {/* 1. COLLECTOR VAULT HERO & SUMMARY METRICS                           */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
              <Layers className="w-4 h-4" />
              <span>Bellevue Food Truck Collector Series</span>
              <span aria-hidden="true">·</span>
              <span>3D Holographic Edition</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight text-balance">
              Food Truck Trading Card Vault
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Visit any food truck in the fleet and check in to collect its custom 3D trading card. Repeat visits upgrade your card rarity from{' '}
              <strong className="text-slate-900 dark:text-white">Street Bronze</strong> to{' '}
              <strong className="text-slate-900 dark:text-white">Chrome Silver</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">Holographic Gold</strong>, and{' '}
              <strong className="text-slate-900 dark:text-white">Mythic Diamond</strong> with increasing window discounts.
            </p>
          </div>

          {/* 4-Column Collector Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Cards Collected
              </div>
              <div className="font-mono tabular-nums text-xl font-black text-slate-900 dark:text-white mt-0.5">
                {totalCollectedCount} / {Math.max(1, totalFleetCount)}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Total Check-Ins
              </div>
              <div className="font-mono tabular-nums text-xl font-black text-slate-900 dark:text-white mt-0.5">
                {totalVisitsLogged}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Sets Completed
              </div>
              <div className="font-mono tabular-nums text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {completedSetsCount} / {cuisineSets.length}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Collector XP
              </div>
              <div className="font-mono tabular-nums text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5">
                +{cardXP} XP
              </div>
            </div>
          </div>
        </div>

        {/* Rarity Tier Legend Bar */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(['bronze', 'silver', 'gold', 'diamond'] as TradingCardRarity[]).map((tierKey) => {
            const meta = RARITY_METADATA[tierKey];
            const tierCount = collectedCardsList.filter((c) => c.rarity === tierKey).length;
            return (
              <button
                key={tierKey}
                type="button"
                onClick={() => setFilterMode(filterMode === tierKey ? 'all' : tierKey)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                  filterMode === tierKey
                    ? 'bg-slate-900 text-white border-amber-500 dark:bg-slate-800'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{meta.label}</span>
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      ({meta.minVisits}+ {meta.minVisits === 1 ? 'visit' : 'visits'})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {meta.perkDiscountPercent}% Window Discount Perk
                  </div>
                </div>
                <span className="font-mono tabular-nums text-sm font-black text-slate-900 dark:text-white pl-2">
                  {tierCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* 2. THEMED CUISINE SETS & DISCOUNT VOUCHER REWARDS                   */}
      {/* =================================================================== */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-amber-500" />
              <span>Themed Cuisine Collector Sets & Bonus Vouchers</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete themed sets of food trucks to unlock instant QR window discount vouchers.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {cuisineSets.map((setItem) => {
            const progressCount = Math.min(setItem.collectedTruckIds.length, setItem.requiredCount);
            const percent = Math.min(
              100,
              Math.round((progressCount / Math.max(1, setItem.requiredCount)) * 100)
            );

            return (
              <div
                key={setItem.id}
                onClick={() => setSelectedSetModal(setItem)}
                className={`rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                  setItem.isCompleted
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-400/60 dark:border-emerald-500/40 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                    <span
                      className={
                        setItem.isCompleted
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      {setItem.isCompleted ? 'Set Completed' : `${setItem.rewardDiscountPercent}% Voucher Set`}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {progressCount}/{setItem.requiredCount}
                    </span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                    {setItem.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {setItem.description}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        setItem.isCompleted ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>

                  {setItem.isCompleted ? (
                    <div className="flex items-center justify-between text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                      <span>Code: {setItem.voucherCode}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>View Qualifying Trucks</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* 3. FILTER & SEARCH CONTROLS FOR THE BINDER                          */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Segmented Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {[
            { id: 'all', label: `All Cards (${catalogItems.length})` },
            { id: 'collected', label: `Collected (${totalCollectedCount})` },
            { id: 'locked', label: `Mystery Silhouettes (${Math.max(0, catalogItems.length - totalCollectedCount)})` },
            { id: 'bronze', label: 'Bronze' },
            { id: 'silver', label: 'Silver' },
            { id: 'gold', label: 'Gold' },
            { id: 'diamond', label: 'Diamond' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filterMode === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-2xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search truck, cuisine, or #001..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          />
        </div>
      </div>

      {/* =================================================================== */}
      {/* 4. 3D TRADING CARD BINDER GRID                                      */}
      {/* =================================================================== */}
      {filteredCatalog.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-500 mx-auto flex items-center justify-center">
            <Layers className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              No Trading Cards Match This Filter
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Switch back to "All Cards" or "Mystery Silhouettes" to check in at a food truck and unlock your next collector card.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFilterMode('all');
              setSearchQuery('');
            }}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-colors cursor-pointer"
          >
            Show All Fleet Cards
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCatalog.map(({ truck, serialNumber, collectedCard }) => (
            <TradingCard3DItem
              key={truck.id}
              truck={truck}
              serialNumber={serialNumber}
              collectedCard={collectedCard}
              todayLocationName={todayLocationsByTruck[truck.id]}
              onOpenCheckIn={(targetTruck, targetSerial) =>
                setActiveCheckInTruck({ truck: targetTruck, serialNumber: targetSerial })
              }
            />
          ))}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL A: CHECK-IN & 3D CARD REVEAL                                  */}
      {/* =================================================================== */}
      {activeCheckInTruck && (
        <TruckCardCheckInModal
          truck={activeCheckInTruck.truck}
          serialNumber={activeCheckInTruck.serialNumber}
          existingCard={collectedCardsMap[activeCheckInTruck.truck.id]}
          userId={userId}
          onClose={() => setActiveCheckInTruck(null)}
          onCardUpdated={(res) => {
            onCardCollected(res);
          }}
        />
      )}

      {/* =================================================================== */}
      {/* MODAL B: THEMED CUISINE SET & VOUCHER DETAILS                       */}
      {/* =================================================================== */}
      {selectedSetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedSetModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                {selectedSetModal.subtitle}
              </span>
              <h3 className="text-xl font-black text-slate-900 dark:text-white">
                {selectedSetModal.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedSetModal.description}
              </p>
            </div>

            {selectedSetModal.isCompleted ? (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Set Reward Unlocked!</span>
                  </span>
                  <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {selectedSetModal.rewardDiscountPercent}% OFF
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 font-medium">
                  {selectedSetModal.rewardLabel}
                </p>
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                  <span className="font-mono tabular-nums text-sm font-black text-slate-900 dark:text-white tracking-wider">
                    {selectedSetModal.voucherCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyVoucher(selectedSetModal.voucherCode)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode === selectedSetModal.voucherCode ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">
                    Reward: {selectedSetModal.rewardLabel}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Collect {Math.max(0, selectedSetModal.requiredCount - selectedSetModal.collectedTruckIds.length)} more qualifying truck card(s) to unlock code.
                  </span>
                </div>
                <span className="font-mono tabular-nums text-sm font-black text-amber-600 dark:text-amber-400">
                  {selectedSetModal.collectedTruckIds.length}/{selectedSetModal.requiredCount}
                </span>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Qualifying Food Trucks ({selectedSetModal.matchingTruckIds.length})
              </h4>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {selectedSetModal.matchingTruckIds.slice(0, 12).map((tid) => {
                  const t = trucks.find((item) => item.id === tid);
                  if (!t) return null;
                  const owned = Boolean(collectedCardsMap[tid]);
                  return (
                    <div
                      key={tid}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={getTruckLogoImage(t)}
                          alt={t.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {t.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {t.cuisine}
                          </p>
                        </div>
                      </div>

                      {owned ? (
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Collected</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSetModal(null);
                            setActiveCheckInTruck({ truck: t, serialNumber: '#001' });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer shrink-0"
                        >
                          Check In
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
