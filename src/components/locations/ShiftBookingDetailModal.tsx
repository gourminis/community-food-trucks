import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, MapPin, Navigation, Calendar, Clock, Truck as TruckIcon, 
  Zap, Info, CheckCircle2, User, Phone, Tag, ExternalLink, 
  Heart, Star, ShieldCheck, ChevronRight, Share2, Copy
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { Link } from 'react-router-dom';
import { AddToCalendarButton } from '../calendar/AddToCalendarButton';
import { RemindMeButton } from '../calendar/RemindMeButton';
import { getTruckCoverImage, getTruckLogoImage } from '../../utils/defaultImages';
import { formatTimeRange12h } from '../../utils/timeUtils';

interface ShiftBookingDetailModalProps {
  schedule: Schedule | null;
  truck: Truck | null;
  location: Location | null;
  isOpen: boolean;
  onClose: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: (truckId: string) => void;
}

export function ShiftBookingDetailModal({
  schedule,
  truck,
  location,
  isOpen,
  onClose,
  isFavorite = false,
  onToggleFavorite
}: ShiftBookingDetailModalProps) {
  const [copiedAddress, setCopiedAddress] = useState(false);

  if (!isOpen || (!schedule && !location && !truck)) return null;

  const truckName = truck?.name || 'Food Truck';
  const cuisine = truck?.cuisine || 'Gourmet Street Food';
  const coverImage = getTruckCoverImage(truck);
  const logoImage = getTruckLogoImage(truck);

  const locName = location?.name || 'Food Truck Parking Hub';
  const address = location?.address || 'Bellevue, WA';

  const formattedDate = schedule?.date 
    ? new Date(schedule.date + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      })
    : 'Upcoming Scheduled Stop';

  const promoDeal = (schedule as any)?.promoDeal || 
                    (schedule as any)?.specialOffer || 
                    truck?.promotionalBadge || 
                    truck?.promoBannerText;

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${locName}, ${address}`)}`;

  const calendarEvent = {
    title: `${truckName} at ${locName}`,
    description: `${truckName} (${cuisine}) serving at ${locName}. Address: ${address}.${schedule?.notes ? ` Special: ${schedule.notes}` : ''}`,
    location: `${locName}, ${address}`,
    date: schedule?.date || new Date().toISOString().split('T')[0],
    startTime: schedule?.startTime,
    endTime: schedule?.endTime
  };

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(`${locName}, ${address}`);
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div 
      className="fixed inset-0 z-[100000] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="relative bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150 transition-colors"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 rounded-full bg-slate-950/60 hover:bg-slate-950 text-white backdrop-blur-md transition-all cursor-pointer shadow-md"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* 1. HERO PHOTO & BADGES */}
        <div className="relative h-56 sm:h-64 w-full bg-slate-100 dark:bg-slate-800 shrink-0">
          <img
            src={coverImage}
            alt={truckName}
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1565120130276-dfbd9a7a3ad7?auto=format&fit=crop&w=1200&q=80';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-black/20" />

          {/* Top Badges */}
          <div className="absolute top-4 left-4 flex items-center gap-2">
            <span className="px-3 py-1 rounded-xl text-xs font-black bg-amber-500 text-slate-950 shadow-xs">
              {location?.city || location?.zone || 'Confirmed Spot'}
            </span>
            {schedule?.spotNumber && (
              <span className="px-3 py-1 rounded-xl text-xs font-black bg-slate-900/80 text-amber-300 backdrop-blur-md border border-white/20">
                Stall Spot #{schedule.spotNumber}
              </span>
            )}
          </div>

          {/* Bottom Truck Identity Strip */}
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={logoImage}
                alt={truckName}
                className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-lg shrink-0 bg-white"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-black text-white drop-shadow-sm truncate">
                    {truckName}
                  </h2>
                  {truck?.rating && (
                    <span className="flex items-center gap-1 text-xs font-black text-amber-300 bg-slate-900/70 px-2 py-0.5 rounded-lg border border-white/10 shrink-0">
                      <Star className="w-3 h-3 fill-amber-300" />
                      <span>{truck.rating}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-amber-300 font-bold truncate mt-0.5">
                  {cuisine}
                </p>
              </div>
            </div>

            {/* Favorite Toggle Button */}
            {truck && onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(truck.id)}
                className="p-2.5 rounded-2xl bg-white/20 hover:bg-white text-white hover:text-slate-950 backdrop-blur-md transition-all cursor-pointer shadow-md shrink-0"
                title={isFavorite ? 'Remove from favorites' : 'Add to favorite trucks'}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-white'}`} />
              </button>
            )}
          </div>
        </div>

        {/* 2. PROMOTION BANNER (if available) */}
        {promoDeal && (
          <div className="bg-gradient-to-r from-rose-500 to-amber-500 text-white px-5 py-2.5 flex items-center justify-between text-xs font-black shadow-xs shrink-0">
            <div className="flex items-center gap-2 truncate">
              <Tag className="w-4 h-4 shrink-0" />
              <span className="truncate">Special Promotion: {promoDeal}</span>
            </div>
            <span className="text-[10px] uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full shrink-0">
              Limited Offer
            </span>
          </div>
        )}

        {/* 3. SCROLLABLE DETAIL CONTENT */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
          {/* Shift Time & Date Card */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 block mb-0.5">
                Confirmed Service Window
              </span>
              <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
                <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>{formattedDate}</span>
              </div>
              {schedule?.startTime && (
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-bold mt-1">
                  <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>Serving {formatTimeRange12h(schedule.startTime, schedule.endTime)}</span>
                </div>
              )}
            </div>

            <div className="shrink-0 self-start sm:self-center">
              <AddToCalendarButton
                event={calendarEvent}
                variant="button"
                buttonText="Add to Calendar"
              />
            </div>
          </div>

          {/* Location & Parking Spot Card */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block mb-0.5">
                  Host Property & Parking Spot
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {locName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{address}</span>
                </p>
              </div>

              <button
                onClick={handleCopyAddress}
                className="px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-750 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors flex items-center gap-1 shadow-2xs shrink-0 cursor-pointer"
                title="Copy address"
              >
                {copiedAddress ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                <span>{copiedAddress ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>

            {/* Parking Instructions / Stall Notes */}
            {location?.parkingInstructions && (
              <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-bold text-slate-900 dark:text-white block mb-0.5">🚗 Parking Spot Guidelines:</span>
                <p className="leading-relaxed">{location.parkingInstructions}</p>
              </div>
            )}

            {/* Amenities Badges */}
            <div className="flex flex-wrap gap-2 text-xs pt-1">
              <span className="px-2.5 py-1 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold rounded-xl border border-slate-200/80 dark:border-slate-700">
                {location?.maxTruckCapacity || 4} Total Stalls
              </span>
              {(location?.has50AmpPower ?? location?.amenities?.has50AmpPower) && (
                <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold rounded-xl border border-emerald-200 dark:border-emerald-800">
                  ⚡ 50A Power On-Site
                </span>
              )}
              {(location?.has30AmpPower ?? location?.amenities?.has30AmpPower) && (
                <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold rounded-xl border border-emerald-200 dark:border-emerald-800">
                  ⚡ 30A Power On-Site
                </span>
              )}
              {((location?.hasPublicRestroom ?? location?.amenities?.hasPublicRestroom) || (location?.hasPrivateRestroom ?? location?.amenities?.hasPrivateRestroom)) && (
                <span className="px-2.5 py-1 bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-bold rounded-xl border border-blue-200 dark:border-blue-800">
                  🚻 Restrooms Available
                </span>
              )}
            </div>
          </div>

          {/* Truck Description & Story */}
          {truck?.description && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                About {truckName}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {truck.description}
              </p>
            </div>
          )}

          {/* Notes for this shift */}
          {schedule?.notes && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200">
              <span className="font-bold block mb-0.5">Shift Notes:</span>
              <p>{schedule.notes}</p>
            </div>
          )}
        </div>

        {/* 4. FOOTER ACTION BAR */}
        <div className="p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <RemindMeButton
            event={{
              eventId: schedule?.id || `loc-${location?.id}`,
              title: `${truckName} at ${locName}`,
              truckName: truckName,
              cuisine: cuisine,
              locationName: locName,
              address: address,
              date: schedule?.date || new Date().toISOString().split('T')[0],
              startTime: schedule?.startTime,
              endTime: schedule?.endTime,
              description: schedule?.notes
            }}
            variant="button"
          />

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black transition-colors flex items-center justify-center gap-2 shadow-xs"
          >
            <Navigation className="w-4 h-4" />
            <span>Turn-by-Turn Directions</span>
          </a>

          {truck && (
            <Link
              to={`/trucks/${truck.id}`}
              className="py-2.5 px-4 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
            >
              <span>View Full Menu & Profile</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          )}

          <button
            onClick={onClose}
            className="py-2.5 px-4 bg-slate-200 dark:bg-slate-750 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
