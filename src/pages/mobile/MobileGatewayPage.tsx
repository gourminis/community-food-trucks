import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  UtensilsCrossed,
  Building2,
  Truck,
  PartyPopper,
  ArrowRight,
  MapPin,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Users,
  DollarSign,
  Calendar,
} from 'lucide-react';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import { MobileAppShell } from '../../components/mobile/MobileAppShell';
import { MobileDraggableBlockWrapper } from '../../components/mobile/MobileDraggableBlockWrapper';
import { useSchedules, useLocations, useTrucks } from '../../hooks/useFirestore';
import { MobileBlockConfig } from '../../services/mobileBuilderService';
import { CartoonFoodTrucksMapGraphic } from '../../components/common/CartoonFoodTrucksMapGraphic';

interface MobileGatewayPageProps {
  embeddedInStudio?: boolean;
}

export const MobileGatewayPage: React.FC<MobileGatewayPageProps> = ({ embeddedInStudio = false }) => {
  const navigate = useNavigate();
  const { config, reorderPageBlocks } = useMobileLayout();
  const { data: schedules } = useSchedules();
  const { data: rawLocations } = useLocations();
  const { data: rawTrucks } = useTrucks();

  // Instant Catering Estimator State
  const [guestCount, setGuestCount] = useState<number>(85);
  const [budgetPerGuest, setBudgetPerGuest] = useState<number>(24);
  const [eventCategory, setEventCategory] = useState<'private' | 'public'>('private');

  // Drag-and-drop state when in studio
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const locationsMap = useMemo(() => {
    const map: Record<string, any> = {};
    rawLocations.forEach((l) => {
      map[l.id] = l;
    });
    return map;
  }, [rawLocations]);

  const trucksMap = useMemo(() => {
    const map: Record<string, any> = {};
    rawTrucks.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [rawTrucks]);

  const activeStops = useMemo(() => {
    const todayList = schedules.filter((s) => s.date === todayStr);
    if (todayList.length > 0) return todayList.slice(0, 6);
    return schedules.filter((s) => s.date >= todayStr).slice(0, 6);
  }, [schedules, todayStr]);

  const totalEstimate = guestCount * budgetPerGuest;
  const recommendedTrucksCount = Math.max(1, Math.ceil(guestCount / 110));

  const pageBlocks = config.pages.home || [];
  const cardRadius = config.globalPhysics.cardRadiusPx;
  const minTouch = config.globalPhysics.minTouchTargetPx;

  const renderBlockContent = (block: MobileBlockConfig) => {
    switch (block.type) {
      case 'hero_banner':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="relative overflow-hidden bg-slate-900 text-white border border-slate-800 shadow-lg"
          >
            {/* Visual Map Banner Top */}
            <div
              style={{ height: `${block.bannerHeightPx}px` }}
              className="relative w-full overflow-hidden bg-slate-950"
            >
              <CartoonFoodTrucksMapGraphic />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-amber-300 font-medium">
                <span>{block.badgeText || '50+ Verified Trucks · King County Permitted'}</span>
              </div>
            </div>

            <div className="p-4 space-y-3">
              <h1
                style={{ textWrap: 'balance' } as React.CSSProperties}
                className="text-xl font-extrabold tracking-tight text-white leading-snug"
              >
                {block.title}
              </h1>
              {block.subtitle && (
                <p className="text-xs text-slate-300 leading-relaxed">{block.subtitle}</p>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/m/catering')}
                  style={{ minHeight: `${minTouch}px` }}
                  className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm active:scale-98 transition-transform cursor-pointer"
                >
                  <UtensilsCrossed className="w-4 h-4 shrink-0" />
                  <span>{block.ctaLabel || 'Catering Quote'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/m/explore')}
                  style={{ minHeight: `${minTouch}px` }}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-98 transition-transform cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Find Live Trucks</span>
                </button>
              </div>
            </div>
          </div>
        );

      case 'instant_catering_estimator':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  Instant Fleet Estimator · Real-Time Pricing
                </div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {block.title}
                </h2>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-lg font-black text-slate-900 dark:text-white">
                  ${totalEstimate.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500">
                  {recommendedTrucksCount} {recommendedTrucksCount === 1 ? 'Truck' : 'Trucks'} · ${budgetPerGuest}/guest
                </div>
              </div>
            </div>

            {/* Event Type Segmented Control */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setEventCategory('private')}
                style={{ minHeight: '38px' }}
                className={`rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  eventCategory === 'private'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Private / Corporate
              </button>
              <button
                type="button"
                onClick={() => setEventCategory('public')}
                style={{ minHeight: '38px' }}
                className={`rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  eventCategory === 'public'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Public Event / Fair
              </button>
            </div>

            {/* Guest Count Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Expected Guests</span>
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {guestCount} guests
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={500}
                step={5}
                value={guestCount}
                onChange={(e) => setGuestCount(Number(e.target.value))}
                className="w-full accent-indigo-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            {/* Budget Per Guest Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Target Per-Person Tier</span>
                </span>
                <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                  ${budgetPerGuest} / person
                </span>
              </div>
              <input
                type="range"
                min={14}
                max={45}
                step={1}
                value={budgetPerGuest}
                onChange={(e) => setBudgetPerGuest(Number(e.target.value))}
                className="w-full accent-emerald-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                navigate(
                  `/m/catering?type=${eventCategory}&guests=${guestCount}&budget=${budgetPerGuest}`
                )
              }
              style={{ minHeight: `${minTouch}px` }}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm active:scale-98 transition-transform cursor-pointer"
            >
              <span>{block.ctaLabel || 'Lock In Estimate & Request Bids'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        );

      case 'gateway_cards': {
        const gatewayItems = [
          {
            id: 'gw_find',
            title: 'Live Truck Map',
            desc: 'GPS radar & menus today',
            meta: 'Bellevue · Redmond · Seattle',
            icon: Compass,
            route: '/m/explore',
            accent: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
          },
          {
            id: 'gw_private',
            title: 'Private Catering',
            desc: 'Corporate lunches & weddings',
            meta: 'Itemized quotes in 24h',
            icon: PartyPopper,
            route: '/m/catering?type=private',
            accent: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
          },
          {
            id: 'gw_public',
            title: 'Public Festivals',
            desc: 'Book high-volume fleets',
            meta: '100 to 5,000+ attendees',
            icon: Calendar,
            route: '/m/catering?type=public',
            accent: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
          },
          {
            id: 'gw_host',
            title: 'Host at Property',
            desc: 'Recurring office rotations',
            meta: 'Zero cost for property hosts',
            icon: Building2,
            route: '/host',
            accent: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
          },
        ];

        const isBento = block.layoutVariant === 'bento_2col';
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {block.title}
              </h2>
              <span className="text-[11px] text-slate-500">Tap to launch</span>
            </div>

            <div className={isBento ? 'grid grid-cols-2 gap-2.5' : 'space-y-2.5'}>
              {gatewayItems.map((item) => {
                const IconComp = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.route)}
                    style={{
                      borderRadius: `${Math.max(12, cardRadius - 4)}px`,
                      minHeight: `${minTouch + 24}px`,
                    }}
                    className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/50 p-3.5 transition-all flex flex-col justify-between gap-2 shadow-2xs active:scale-98 cursor-pointer"
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${item.accent}`}>
                        <IconComp className="w-4 h-4" />
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div>
                      <div className="font-extrabold text-xs text-slate-900 dark:text-white leading-snug">
                        {item.title}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {item.desc}
                      </p>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                        {item.meta}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case 'live_today_carousel':
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeStops.length} verified trucks scheduled
                </p>
              </div>
              <Link
                to="/m/explore"
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
              >
                {block.ctaLabel || 'Open Map →'}
              </Link>
            </div>

            {activeStops.length === 0 ? (
              <div
                style={{ borderRadius: `${cardRadius}px` }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-center space-y-2"
              >
                <p className="text-xs text-slate-500">
                  Browse our full fleet directory to see menus and book catering.
                </p>
                <Link
                  to="/m/trucks"
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600"
                >
                  <span>Browse All Food Trucks</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="flex items-stretch gap-3 overflow-x-auto pb-2 no-scrollbar">
                {activeStops.map((sched) => {
                  const truck = trucksMap[sched.truckId];
                  const loc = locationsMap[sched.locationId];
                  if (!truck) return null;
                  return (
                    <div
                      key={sched.id}
                      onClick={() => navigate(`/m/trucks/${truck.id}`)}
                      style={{ borderRadius: `${Math.max(12, cardRadius - 4)}px` }}
                      className="min-w-[235px] max-w-[235px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col justify-between gap-2.5 shadow-2xs shrink-0 cursor-pointer active:scale-98 transition-transform"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 font-black text-sm flex items-center justify-center shrink-0">
                          {truck.name?.charAt(0) || 'T'}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {truck.name}
                          </h3>
                          <div className="text-[11px] text-slate-500 truncate">
                            {truck.cuisine} · {truck.priceCategory || '$$'}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                            {loc?.name || 'Bellevue Hub'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono tabular-nums text-[10px] text-slate-500">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {sched.startTime} - {sched.endTime}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'trust_proof_strip':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-slate-900 text-slate-200 border border-slate-800 p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>{block.title}</span>
              </span>
              <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                100% Verified
              </span>
            </div>
            <div className="text-[11px] text-slate-400 leading-relaxed">
              Every dispatched food truck carries active King County Public Health permits, Bellevue Fire suppression clearance, and $2M commercial general liability COI coverage.
            </div>
            <div className="pt-1 flex items-center justify-between text-[11px] font-semibold text-amber-400">
              <span>Are you a licensed food truck vendor?</span>
              <Link to="/register-truck" className="underline whitespace-nowrap shrink-0">
                Join Fleet →
              </Link>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <MobileAppShell pageTitle="Bellevue Trucks" embeddedInStudio={embeddedInStudio}>
      {pageBlocks.map((block, idx) => (
        <MobileDraggableBlockWrapper
          key={block.id}
          pageKey="home"
          block={block}
          index={idx}
          totalBlocks={pageBlocks.length}
          interactiveStudioMode={embeddedInStudio}
          onDragStartIndex={(i) => setDragFromIdx(i)}
          onDragEnterIndex={(targetIdx) => {
            if (dragFromIdx !== null && dragFromIdx !== targetIdx) {
              reorderPageBlocks('home', dragFromIdx, targetIdx);
              setDragFromIdx(targetIdx);
            }
          }}
          onDragEndBlock={() => setDragFromIdx(null)}
        >
          {renderBlockContent(block)}
        </MobileDraggableBlockWrapper>
      ))}
    </MobileAppShell>
  );
};
