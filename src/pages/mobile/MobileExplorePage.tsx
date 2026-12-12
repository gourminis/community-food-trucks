import React, { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Mic,
  MapPin,
  Clock,
  Calendar,
  ArrowRight,
  X,
  ChevronUp,
  ChevronDown,
  Truck as TruckIcon,
  UtensilsCrossed,
} from 'lucide-react';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import { MobileAppShell } from '../../components/mobile/MobileAppShell';
import { MobileDraggableBlockWrapper } from '../../components/mobile/MobileDraggableBlockWrapper';
import { FoodTruckMap } from '../../components/FoodTruckMap';
import { useSchedules, useLocations, useTrucks } from '../../hooks/useFirestore';
import { useSpeechRecognition, parseFoodTruckVoiceCommand } from '../../hooks/useSpeechRecognition';
import { FavoriteButton } from '../../components/trucks/FavoriteButton';
import { MobileBlockConfig } from '../../services/mobileBuilderService';

interface MobileExplorePageProps {
  embeddedInStudio?: boolean;
  initialDirectoryMode?: boolean;
}

export const MobileExplorePage: React.FC<MobileExplorePageProps> = ({
  embeddedInStudio = false,
  initialDirectoryMode = false,
}) => {
  const navigate = useNavigate();
  const { config, reorderPageBlocks } = useMobileLayout();
  const { data: schedules } = useSchedules();
  const { data: rawLocations } = useLocations();
  const { data: rawTrucks } = useTrucks();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState<string>('All');
  const [filterMode, setFilterMode] = useState<'today' | 'upcoming' | 'directory'>(
    initialDirectoryMode ? 'directory' : 'today'
  );
  const [sheetSnap, setSheetSnap] = useState<'peek' | 'half' | 'full'>('half');
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);

  const {
    isListening,
    transcript: voiceTranscript,
    startListening,
    stopListening,
  } = useSpeechRecognition();

  useEffect(() => {
    if (voiceTranscript && voiceTranscript.trim()) {
      const parsed = parseFoodTruckVoiceCommand(voiceTranscript.trim());
      if (parsed.isResetIntent) {
        setSearchQuery('');
        setSelectedCuisine('All');
        return;
      }
      if (parsed.detectedCraving) {
        setSelectedCuisine(parsed.detectedCraving);
      }
      if (parsed.detectedKeyword) {
        setSearchQuery(parsed.detectedKeyword);
      }
    }
  }, [voiceTranscript]);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const locations = useMemo(() => {
    const map: Record<string, any> = {};
    rawLocations.forEach((l) => {
      map[l.id] = l;
    });
    return map;
  }, [rawLocations]);

  const trucks = useMemo(() => {
    const map: Record<string, any> = {};
    rawTrucks.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [rawTrucks]);

  const availableCuisines = useMemo(() => {
    const set = new Set<string>();
    rawTrucks.forEach((t) => {
      if (t.cuisine) set.add(t.cuisine);
    });
    return ['All', ...Array.from(set).sort()];
  }, [rawTrucks]);

  const filteredSchedules = useMemo(() => {
    const base =
      filterMode === 'today'
        ? schedules.filter((s) => s.date === todayStr)
        : schedules.filter((s) => s.date >= todayStr);

    const effectiveBase =
      filterMode === 'today' && base.length === 0
        ? schedules.filter((s) => s.date >= todayStr)
        : base;

    const q = searchQuery.trim().toLowerCase();
    return effectiveBase.filter((sched) => {
      const truck = trucks[sched.truckId];
      if (!truck) return false;
      const loc = locations[sched.locationId];
      if (loc && loc.status === 'closed') return false;
      if (selectedCuisine !== 'All' && truck.cuisine !== selectedCuisine) return false;
      if (q) {
        const match =
          truck.name?.toLowerCase().includes(q) ||
          truck.cuisine?.toLowerCase().includes(q) ||
          loc?.name?.toLowerCase().includes(q) ||
          loc?.address?.toLowerCase().includes(q);
        return Boolean(match);
      }
      return true;
    });
  }, [schedules, todayStr, filterMode, trucks, locations, selectedCuisine, searchQuery]);

  const filteredTruckDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawTrucks.filter((truck) => {
      if (selectedCuisine !== 'All' && truck.cuisine !== selectedCuisine) return false;
      if (q) {
        return (
          truck.name?.toLowerCase().includes(q) ||
          truck.cuisine?.toLowerCase().includes(q) ||
          truck.description?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rawTrucks, selectedCuisine, searchQuery]);

  const pageBlocks = config.pages.explore || [];
  const cardRadius = config.globalPhysics.cardRadiusPx;
  const minTouch = config.globalPhysics.minTouchTargetPx;

  const mapHeightPx = sheetSnap === 'peek' ? 320 : sheetSnap === 'half' ? 220 : 130;

  const renderBlock = (block: MobileBlockConfig) => {
    switch (block.type) {
      case 'search_and_cuisine_bar':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 shadow-2xs"
          >
            {/* Search & Voice Input */}
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tacos, BBQ, truck or hub..."
                style={{ minHeight: `${minTouch}px` }}
                className="w-full pl-9 pr-20 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
              <div className="absolute right-2 flex items-center gap-1">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => (isListening ? stopListening() : startListening())}
                  className={`p-2 rounded-lg transition-colors cursor-pointer ${
                    isListening
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                  title="Voice search"
                >
                  <Mic className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Mode Segmented Filter */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setFilterMode('today')}
                style={{ minHeight: '36px' }}
                className={`rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === 'today'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('upcoming')}
                style={{ minHeight: '36px' }}
                className={`rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === 'upcoming'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Upcoming
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('directory')}
                style={{ minHeight: '36px' }}
                className={`rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === 'directory'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All Trucks ({rawTrucks.length})
              </button>
            </div>

            {/* Horizontal Cuisine Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {availableCuisines.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedCuisine(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCuisine === c
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        );

      case 'map_viewport_sheet':
        if (filterMode === 'directory') return null;
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs"
          >
            <FoodTruckMap
              schedules={filteredSchedules}
              locations={locations}
              trucks={trucks}
              selectedCity="ALL"
              selectedScheduleId={selectedScheduleId}
              onSelectSchedule={(id) => setSelectedScheduleId(id)}
              height={`${mapHeightPx}px`}
            />

            {/* Physics Sheet Grab Handle Bar */}
            <div className="bg-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between border-t border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-1.5 bg-slate-600 rounded-full" />
                <span className="text-xs font-bold font-mono tabular-nums">
                  {filteredSchedules.length} Live Stops
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setSheetSnap((prev) =>
                      prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'peek'
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-amber-400 flex items-center gap-1 cursor-pointer"
                >
                  {sheetSnap === 'full' ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Expand Map</span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Expand List</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );

      case 'schedule_roster_list':
        if (filterMode === 'directory') {
          return (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Verified Food Truck Fleet ({filteredTruckDirectory.length})
                </h2>
              </div>
              <div className="space-y-2.5">
                {filteredTruckDirectory.map((truck) => (
                  <div
                    key={truck.id}
                    onClick={() => navigate(`/m/trucks/${truck.id}`)}
                    style={{ borderRadius: `${cardRadius}px` }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 shadow-2xs cursor-pointer active:scale-99 transition-transform"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-black text-base flex items-center justify-center shrink-0">
                        {truck.name?.charAt(0) || <TruckIcon className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {truck.name}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          {truck.cuisine} · {truck.priceCategory || '$$'}
                        </p>
                        {truck.description && (
                          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {truck.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/m/catering?truck=${truck.id}`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Book
                      </button>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        return (
          <div className="space-y-2.5">
            {filteredSchedules.map((sched) => {
              const truck = trucks[sched.truckId];
              const loc = locations[sched.locationId];
              if (!truck) return null;
              const isSelected = sched.id === selectedScheduleId;

              return (
                <div
                  key={sched.id}
                  onClick={() => setSelectedScheduleId(sched.id)}
                  style={{ borderRadius: `${cardRadius}px` }}
                  className={`bg-white dark:bg-slate-900 border p-3.5 space-y-3 shadow-2xs transition-all ${
                    isSelected
                      ? 'border-amber-500 ring-2 ring-amber-400/50'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div
                      onClick={() => navigate(`/m/trucks/${truck.id}`)}
                      className="flex items-center gap-3 min-w-0 cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-black text-base flex items-center justify-center shrink-0">
                        {truck.name?.charAt(0) || 'T'}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {truck.name}
                        </h3>
                        <div className="text-xs text-slate-500 truncate">
                          {truck.cuisine} · {sched.date} · {sched.startTime}-{sched.endTime}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <FavoriteButton truckId={truck.id} variant="icon" />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                      <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate font-medium">
                        {loc?.name || 'Bellevue Stop'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {loc && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                            `${loc.name}, ${loc.address}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[11px] whitespace-nowrap shrink-0"
                        >
                          Directions ↗
                        </a>
                      )}
                      <Link
                        to={`/m/trucks/${truck.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold text-[11px] whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                      >
                        <span>Menu</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <MobileAppShell
      pageTitle={filterMode === 'directory' ? 'Truck Directory' : 'Live Map & Stops'}
      showBackButton
      embeddedInStudio={embeddedInStudio}
    >
      {pageBlocks.map((block, idx) => (
        <MobileDraggableBlockWrapper
          key={block.id}
          pageKey="explore"
          block={block}
          index={idx}
          totalBlocks={pageBlocks.length}
          interactiveStudioMode={embeddedInStudio}
          onDragStartIndex={(i) => setDragFromIdx(i)}
          onDragEnterIndex={(targetIdx) => {
            if (dragFromIdx !== null && dragFromIdx !== targetIdx) {
              reorderPageBlocks('explore', dragFromIdx, targetIdx);
              setDragFromIdx(targetIdx);
            }
          }}
          onDragEndBlock={() => setDragFromIdx(null)}
        >
          {renderBlock(block)}
        </MobileDraggableBlockWrapper>
      ))}
    </MobileAppShell>
  );
};
