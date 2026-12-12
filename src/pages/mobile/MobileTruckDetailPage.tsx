import React, { useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  MapPin,
  Clock,
  Calendar,
  UtensilsCrossed,
  Star,
  Bell,
  MessageSquare,
  ArrowRight,
  Truck as TruckIcon,
} from 'lucide-react';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import { MobileAppShell } from '../../components/mobile/MobileAppShell';
import { MobileDraggableBlockWrapper } from '../../components/mobile/MobileDraggableBlockWrapper';
import { useTruck, useMenuItems, useSchedules, useLocations, useTrucks } from '../../hooks/useFirestore';
import { FavoriteButton } from '../../components/trucks/FavoriteButton';
import { ShareButton } from '../../components/common/ShareButton';
import { SubscribeModal } from '../../components/trucks/SubscribeModal';
import { FoodTruckChatModal } from '../../components/messaging/FoodTruckChatModal';
import { MobileBlockConfig } from '../../services/mobileBuilderService';

interface MobileTruckDetailPageProps {
  embeddedInStudio?: boolean;
  previewTruckId?: string;
}

export const MobileTruckDetailPage: React.FC<MobileTruckDetailPageProps> = ({
  embeddedInStudio = false,
  previewTruckId,
}) => {
  const { truckId: paramTruckId } = useParams<{ truckId: string }>();
  const navigate = useNavigate();
  const { config, reorderPageBlocks } = useMobileLayout();
  const { data: allTrucks } = useTrucks();

  const effectiveTruckId = useMemo(() => {
    if (paramTruckId) return paramTruckId;
    if (previewTruckId) return previewTruckId;
    return allTrucks[0]?.id || 'truck-1';
  }, [paramTruckId, previewTruckId, allTrucks]);

  const { data: truck } = useTruck(effectiveTruckId);
  const { data: menuItems } = useMenuItems(effectiveTruckId);
  const { data: rawSchedules } = useSchedules(effectiveTruckId);
  const { data: rawLocations } = useLocations();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isSubscribeOpen, setIsSubscribeOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);

  const fallbackTruck = truck ||
    allTrucks[0] || {
      id: effectiveTruckId,
      name: 'Bellevue Gourmet Truck',
      cuisine: 'Pacific Northwest Street Food',
      description: 'Freshly prepared local ingredients served hot at Bellevue hubs and private catering events.',
      priceCategory: '$$',
      ownerId: 'demo',
    };

  const categories = useMemo(() => {
    const set = new Set<string>();
    menuItems.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return ['All', ...Array.from(set)];
  }, [menuItems]);

  const filteredMenu = useMemo(() => {
    if (selectedCategory === 'All') return menuItems;
    return menuItems.filter((i) => i.category === selectedCategory);
  }, [menuItems, selectedCategory]);

  const locationsMap = useMemo(() => {
    const map: Record<string, any> = {};
    rawLocations.forEach((l) => {
      map[l.id] = l;
    });
    return map;
  }, [rawLocations]);

  const upcomingSchedules = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    return rawSchedules
      .filter((s) => s.date >= todayStr)
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
      .slice(0, 5);
  }, [rawSchedules]);

  const pageBlocks = config.pages.truck_detail || [];
  const cardRadius = config.globalPhysics.cardRadiusPx;
  const minTouch = config.globalPhysics.minTouchTargetPx;

  const renderBlock = (block: MobileBlockConfig) => {
    switch (block.type) {
      case 'truck_profile_header':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-slate-900 text-white border border-slate-800 overflow-hidden shadow-md"
          >
            <div className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {fallbackTruck.logo ? (
                    <img
                      src={fallbackTruck.logo}
                      alt={fallbackTruck.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-2xl object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-amber-500 text-slate-950 font-black text-xl flex items-center justify-center shrink-0">
                      {fallbackTruck.name?.charAt(0) || <TruckIcon className="w-6 h-6" />}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-amber-400">
                      {fallbackTruck.cuisine} · {fallbackTruck.priceCategory || '$$'}
                    </div>
                    <h1 className="text-lg font-extrabold tracking-tight text-white truncate">
                      {fallbackTruck.name}
                    </h1>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <FavoriteButton truckId={fallbackTruck.id} variant="icon" />
                  <ShareButton
                    title={`${fallbackTruck.name} - Bellevue Food Trucks`}
                    text={`Check out ${fallbackTruck.name} menu & schedule!`}
                    url={`${window.location.origin}/m/trucks/${fallbackTruck.id}`}
                    variant="icon"
                  />
                </div>
              </div>

              {fallbackTruck.description && (
                <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                  {fallbackTruck.description}
                </p>
              )}
            </div>
          </div>
        );

      case 'truck_action_dock':
        return (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => navigate(`/catering?truck=${fallbackTruck.id}`)}
              style={{
                borderRadius: `${Math.max(12, cardRadius - 4)}px`,
                minHeight: `${minTouch + 8}px`,
              }}
              className="p-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-98 transition-transform"
            >
              <UtensilsCrossed className="w-4 h-4 shrink-0" />
              <span>Book Catering</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(`/trucks/${fallbackTruck.id}/review`)}
              style={{
                borderRadius: `${Math.max(12, cardRadius - 4)}px`,
                minHeight: `${minTouch + 8}px`,
              }}
              className="p-3 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-98 transition-transform"
            >
              <Star className="w-4 h-4 shrink-0" />
              <span>Leave Window Review</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSubscribeOpen(true)}
              style={{
                borderRadius: `${Math.max(12, cardRadius - 4)}px`,
                minHeight: `${minTouch}px`,
              }}
              className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-amber-500" />
              <span>Get Stop Alerts</span>
            </button>

            <button
              type="button"
              onClick={() => setIsChatOpen(true)}
              style={{
                borderRadius: `${Math.max(12, cardRadius - 4)}px`,
                minHeight: `${minTouch}px`,
              }}
              className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
              <span>Message Chef</span>
            </button>
          </div>
        );

      case 'truck_menu_list':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {block.title} ({filteredMenu.length})
              </h2>
            </div>

            {categories.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {filteredMenu.length === 0 ? (
              <div
                style={{ borderRadius: `${cardRadius}px` }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 text-center space-y-2"
              >
                <p className="text-xs text-slate-500">
                  Daily seasonal menu rotates live at the truck window. Request a custom catering menu below!
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/catering?truck=${fallbackTruck.id}`)}
                  className="text-xs font-bold text-indigo-600 underline cursor-pointer"
                >
                  Request Custom Catering Menu →
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredMenu.map((item) => (
                  <div
                    key={item.id}
                    style={{ borderRadius: `${cardRadius}px` }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex items-start justify-between gap-3 shadow-2xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {item.name}
                        </h3>
                        <span className="font-mono tabular-nums text-xs font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                          ${Number(item.price || 0).toFixed(2)}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                      {item.category && (
                        <div className="text-[10px] text-slate-400">{item.category}</div>
                      )}
                    </div>

                    {item.image && (
                      <img
                        src={item.image}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-slate-100 dark:border-slate-800 shrink-0"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'truck_schedule_strip':
        return (
          <div className="space-y-2.5">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white px-0.5">
              {block.title}
            </h2>

            {upcomingSchedules.length === 0 ? (
              <div
                style={{ borderRadius: `${cardRadius}px` }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 flex items-center justify-between"
              >
                <span>Get notified as soon as new stops are posted.</span>
                <button
                  type="button"
                  onClick={() => setIsSubscribeOpen(true)}
                  className="font-bold text-indigo-600 underline shrink-0 cursor-pointer"
                >
                  Notify Me
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {upcomingSchedules.map((sched) => {
                  const loc = locationsMap[sched.locationId];
                  return (
                    <div
                      key={sched.id}
                      style={{ borderRadius: `${cardRadius}px` }}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {loc?.name || 'Bellevue Hub'}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {sched.date} · {sched.startTime} - {sched.endTime}
                        </div>
                      </div>

                      {loc && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                            `${loc.name}, ${loc.address}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-bold whitespace-nowrap shrink-0"
                        >
                          Directions ↗
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <MobileAppShell
      pageTitle={fallbackTruck.name}
      showBackButton
      embeddedInStudio={embeddedInStudio}
    >
      {pageBlocks.map((block, idx) => (
        <MobileDraggableBlockWrapper
          key={block.id}
          pageKey="truck_detail"
          block={block}
          index={idx}
          totalBlocks={pageBlocks.length}
          interactiveStudioMode={embeddedInStudio}
          onDragStartIndex={(i) => setDragFromIdx(i)}
          onDragEnterIndex={(targetIdx) => {
            if (dragFromIdx !== null && dragFromIdx !== targetIdx) {
              reorderPageBlocks('truck_detail', dragFromIdx, targetIdx);
              setDragFromIdx(targetIdx);
            }
          }}
          onDragEndBlock={() => setDragFromIdx(null)}
        >
          {renderBlock(block)}
        </MobileDraggableBlockWrapper>
      ))}

      <SubscribeModal
        truck={fallbackTruck as any}
        isOpen={isSubscribeOpen}
        onClose={() => setIsSubscribeOpen(false)}
        onSubscribed={() => setIsSubscribeOpen(false)}
      />

      <FoodTruckChatModal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        truck={fallbackTruck as any}
      />
    </MobileAppShell>
  );
};
