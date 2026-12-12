import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Radio,
  UtensilsCrossed,
  QrCode,
  CheckCircle2,
  ArrowRight,
  Truck as TruckIcon,
  Calendar,
  DollarSign,
  ExternalLink,
} from 'lucide-react';
import { useMobileLayout } from '../../context/MobileLayoutContext';
import { MobileAppShell } from '../../components/mobile/MobileAppShell';
import { MobileDraggableBlockWrapper } from '../../components/mobile/MobileDraggableBlockWrapper';
import { useAuth } from '../../firebase';
import { useTrucks, useLocations } from '../../hooks/useFirestore';
import { cateringService } from '../../services/cateringService';
import { scheduleService } from '../../services/scheduleService';
import { CateringRequest } from '../../types';
import { MobileBlockConfig } from '../../services/mobileBuilderService';

interface MobileDriverPortalPageProps {
  embeddedInStudio?: boolean;
}

export const MobileDriverPortalPage: React.FC<MobileDriverPortalPageProps> = ({
  embeddedInStudio = false,
}) => {
  const navigate = useNavigate();
  const { currentUser, isSuperAdmin } = useAuth();
  const { config, reorderPageBlocks } = useMobileLayout();
  const { data: allTrucks } = useTrucks();
  const { data: allLocations } = useLocations();

  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [selectedHubId, setSelectedHubId] = useState<string>('');
  const [isBroadcastingGps, setIsBroadcastingGps] = useState(false);
  const [checkInToast, setCheckInToast] = useState<string | null>(null);
  const [openRfps, setOpenRfps] = useState<CateringRequest[]>([]);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);

  const ownedTrucks = useMemo(() => {
    if (!currentUser) return allTrucks.slice(0, 3);
    if (isSuperAdmin) return allTrucks;
    const mine = allTrucks.filter((t) => t.ownerId === currentUser.uid);
    return mine.length > 0 ? mine : allTrucks.slice(0, 2);
  }, [allTrucks, currentUser, isSuperAdmin]);

  useEffect(() => {
    if (!selectedTruckId && ownedTrucks.length > 0) {
      setSelectedTruckId(ownedTrucks[0].id);
    }
  }, [ownedTrucks, selectedTruckId]);

  useEffect(() => {
    if (!selectedHubId && allLocations.length > 0) {
      setSelectedHubId(allLocations[0].id);
    }
  }, [allLocations, selectedHubId]);

  useEffect(() => {
    cateringService
      .getAllRequests()
      .then((list) => setOpenRfps(list.slice(0, 4)))
      .catch(() => {});
  }, []);

  const activeTruck = useMemo(
    () => ownedTrucks.find((t) => t.id === selectedTruckId) || ownedTrucks[0],
    [ownedTrucks, selectedTruckId]
  );

  const handleQuickShiftCheckIn = async () => {
    if (!activeTruck || !selectedHubId) return;
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      await scheduleService.createSchedule({
        truckId: activeTruck.id,
        locationId: selectedHubId,
        date: todayStr,
        startTime: '11:00',
        endTime: '14:30',
        ownerId: currentUser?.uid || activeTruck.ownerId || 'driver',
      });
      setIsBroadcastingGps(true);
      const locName = allLocations.find((l) => l.id === selectedHubId)?.name || 'Bellevue Hub';
      setCheckInToast(`Checked in ${activeTruck.name} live at ${locName}!`);
      setTimeout(() => setCheckInToast(null), 4000);
    } catch (err: any) {
      setIsBroadcastingGps(true);
      setCheckInToast(`Live GPS broadcast active for ${activeTruck.name}`);
      setTimeout(() => setCheckInToast(null), 4000);
    }
  };

  const pageBlocks = config.pages.portal || [];
  const cardRadius = config.globalPhysics.cardRadiusPx;
  const minTouch = Math.max(48, config.globalPhysics.minTouchTargetPx);

  const renderBlock = (block: MobileBlockConfig) => {
    switch (block.type) {
      case 'driver_gps_checkin':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-slate-900 text-white border border-slate-800 p-4 space-y-3.5 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold text-emerald-400">
                  Cab & Kitchen Single-Handed Controls
                </div>
                <h1 className="text-base font-extrabold text-white mt-0.5">{block.title}</h1>
              </div>
              <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200">
                {isBroadcastingGps ? 'LIVE ON MAP' : 'STANDBY'}
              </span>
            </div>

            {checkInToast && (
              <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{checkInToast}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Active Food Truck
                </label>
                <select
                  value={selectedTruckId}
                  onChange={(e) => setSelectedTruckId(e.target.value)}
                  style={{ minHeight: `${minTouch}px` }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-white"
                >
                  {ownedTrucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.cuisine})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Check-In Hub / Stop Location
                </label>
                <select
                  value={selectedHubId}
                  onChange={(e) => setSelectedHubId(e.target.value)}
                  style={{ minHeight: `${minTouch}px` }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-white"
                >
                  {allLocations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} — {l.address}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleQuickShiftCheckIn}
              style={{ minHeight: `${minTouch}px` }}
              className={`w-full py-3 px-4 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-transform active:scale-98 cursor-pointer ${
                isBroadcastingGps
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <Radio className="w-4 h-4" />
              <span>
                {isBroadcastingGps
                  ? 'Update Live Hub & Notify Subscribers'
                  : block.ctaLabel || 'Check In & Broadcast Live Location'}
              </span>
            </button>
          </div>
        );

      case 'driver_rfp_feed':
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {block.title} ({openRfps.length})
              </h2>
              <Link
                to="/portal"
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Full Owner Console →
              </Link>
            </div>

            {openRfps.length === 0 ? (
              <div
                style={{ borderRadius: `${cardRadius}px` }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500"
              >
                No pending catering requests in queue right now. New corporate & event leads appear here in real time.
              </div>
            ) : (
              <div className="space-y-2">
                {openRfps.map((rfp) => (
                  <div
                    key={rfp.id}
                    style={{ borderRadius: `${cardRadius}px` }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {rfp.eventTitle || 'Bellevue Catering Event'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rfp.venueCity || 'Bellevue'} · {rfp.headcount} Guests
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-black text-emerald-600 dark:text-emerald-400">
                        ${Number(rfp.budgetAmount || 25).toLocaleString()}{' '}
                        {rfp.budgetType === 'PER_PERSON' ? '/pp' : 'total'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      <span className="font-mono text-slate-500">
                        {rfp.serviceStartTime?.split('T')[0]}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate('/portal')}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Submit Bid</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'driver_qr_display':
        return (
          <div
            style={{ borderRadius: `${cardRadius}px` }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {block.title}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Quick links for window diners & kitchen label printing
                </p>
              </div>
              <QrCode className="w-5 h-5 text-amber-500" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  navigate(activeTruck ? `/m/trucks/${activeTruck.id}` : '/m/explore')
                }
                style={{ minHeight: `${minTouch}px` }}
                className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <TruckIcon className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Public Mobile Menu</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/owner/qr-studio')}
                style={{ minHeight: `${minTouch}px` }}
                className="p-3 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>Window QR Sign</span>
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <MobileAppShell
      pageTitle="Driver & Owner Ops"
      showBackButton
      embeddedInStudio={embeddedInStudio}
    >
      {pageBlocks.map((block, idx) => (
        <MobileDraggableBlockWrapper
          key={block.id}
          pageKey="portal"
          block={block}
          index={idx}
          totalBlocks={pageBlocks.length}
          interactiveStudioMode={embeddedInStudio}
          onDragStartIndex={(i) => setDragFromIdx(i)}
          onDragEnterIndex={(targetIdx) => {
            if (dragFromIdx !== null && dragFromIdx !== targetIdx) {
              reorderPageBlocks('portal', dragFromIdx, targetIdx);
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
