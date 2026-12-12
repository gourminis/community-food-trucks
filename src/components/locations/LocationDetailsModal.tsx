import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, MapPin, Navigation, Calendar, Clock, Truck as TruckIcon, 
  Zap, Info, CheckCircle2, Phone, User, ShieldCheck, Download, 
  ChevronRight, Utensils, Tag, Printer
} from 'lucide-react';
import { Location, Schedule, Truck } from '../../types';
import { Link } from 'react-router-dom';
import { AddToCalendarButton, downloadLocationScheduleIcs } from '../calendar/AddToCalendarButton';
import { ClaimListingModal } from '../common/ClaimListingModal';
import { ExternalLink, Globe } from 'lucide-react';
import { getActiveSpecialOfferLabel } from '../../utils/specialOfferUtils';

interface LocationDetailsModalProps {
  location: Location | null;
  schedules: Schedule[];
  trucks: Record<string, Truck>;
  isOpen: boolean;
  onClose: () => void;
  onSelectShift?: (schedule: Schedule, truck: Truck | null, location: Location) => void;
  onOpenPrintCalendar?: (location: Location) => void;
}

export function LocationDetailsModal({
  location,
  schedules,
  trucks,
  isOpen,
  onClose,
  onSelectShift,
  onOpenPrintCalendar
}: LocationDetailsModalProps) {
  const [downloadAllSuccess, setDownloadAllSuccess] = useState(false);
  const [isClaimLocationOpen, setIsClaimLocationOpen] = useState(false);

  if (!isOpen || !location) return null;

  const isGhostLocation = Boolean(location.isGhost || location.managerUserId === 'GHOST_UNCLAIMED');

  // Filter schedules specifically for this location
  const todayStr = new Date().toISOString().split('T')[0];
  const locSchedules = schedules
    .filter(s => s.locationId === location.id && s.date >= todayStr)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location.name}, ${location.address}`)}`;

  // Prepare calendar event payload list
  const calendarEvents = locSchedules.map(s => {
    const truck = trucks[s.truckId];
    const truckName = truck ? truck.name : 'Food Truck';
    const cuisine = truck ? truck.cuisine : '';

    return {
      title: `${truckName} at ${location.name}`,
      description: `${truckName} (${cuisine}) food truck stop at ${location.name}. Address: ${location.address}.${s.notes ? ` Notes: ${s.notes}` : ''}`,
      location: `${location.name}, ${location.address}`,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime
    };
  });

  const handleDownloadAllShifts = () => {
    if (calendarEvents.length === 0) return;
    downloadLocationScheduleIcs(location.name, calendarEvents);
    setDownloadAllSuccess(true);
    setTimeout(() => setDownloadAllSuccess(false), 2500);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[99990] overflow-y-auto bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div 
        className="relative bg-white dark:bg-slate-900 w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh] transition-colors"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 p-6 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
              {location.city || location.zone || 'Regional Hub'}
            </span>
            <span className="text-xs text-slate-300 flex items-center gap-1 font-semibold">
              <TruckIcon className="w-3.5 h-3.5 text-indigo-400" /> Max Capacity: {location.maxTruckCapacity || 4} Trucks
            </span>
            {isGhostLocation && (
              <span className="text-xs text-amber-300 font-semibold">
                · {location.verificationStatus === 'claim_pending' ? 'Community Listed · Claim Pending' : 'Community Listed · Unverified Hub'}
              </span>
            )}
          </div>

          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">{location.name}</h2>
          <p className="text-sm text-slate-300 mt-1 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{location.address}</span>
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white transition-colors shadow-xs"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Get Directions</span>
            </a>

            {onOpenPrintCalendar && (
              <button
                type="button"
                onClick={() => onOpenPrintCalendar(location)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Export Calendar (Monthly &amp; Weekly)</span>
              </button>
            )}

            {calendarEvents.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadAllShifts}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadAllSuccess ? 'ICS Downloaded!' : `Add All ${locSchedules.length} Events to Calendar`}</span>
              </button>
            )}

            {location.externalScheduleUrl && (
              <a
                href={location.externalScheduleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors shadow-xs"
              >
                <Globe className="w-3.5 h-3.5 text-amber-300" />
                <span>Official Public Schedule</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            {isGhostLocation && location.verificationStatus !== 'claim_pending' && (
              <button
                type="button"
                onClick={() => setIsClaimLocationOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer shadow-xs"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Claim This Location</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 bg-white dark:bg-slate-900">
          {/* Quick Amenities & On-Site Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" /> Utility Power & Restrooms
              </h4>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(location.has50AmpPower ?? location.amenities?.has50AmpPower) ? (
                  <span className="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800">
                    ✓ 50A Power On-Site
                  </span>
                ) : (
                  <span className="bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-xl">
                    Generator Power Required
                  </span>
                )}
                {(location.has30AmpPower ?? location.amenities?.has30AmpPower) && (
                  <span className="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800">
                    ✓ 30A Power On-Site
                  </span>
                )}
                {((location.hasPublicRestroom ?? location.amenities?.hasPublicRestroom) || (location.hasPrivateRestroom ?? location.amenities?.hasPrivateRestroom)) && (
                  <span className="bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-bold px-2.5 py-1 rounded-xl border border-blue-200 dark:border-blue-800">
                    ✓ On-Site Restrooms
                  </span>
                )}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-indigo-500" /> Parking & Site Info
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {location.parkingInstructions || 'Designated parking spots reserved for authorized food trucks during scheduled hours.'}
              </p>
              {location.contactName && (
                <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Contact: {location.contactName} {location.contactPhone && `(${location.contactPhone})`}</span>
                </div>
              )}
            </div>
          </div>

          {/* Eye-Level Street View Ground Photo Preview Card */}
          {(() => {
            const lat = typeof location.latitude === 'number' && location.latitude !== 0 ? location.latitude : 47.6101;
            const lng = typeof location.longitude === 'number' && location.longitude !== 0 ? location.longitude : -122.2015;
            const mapKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
            const personEyeLevelUrl = `https://maps.googleapis.com/maps/api/streetview?size=800x480&location=${lat},${lng}&fov=90&heading=0&pitch=5&radius=100&source=outdoor&key=${mapKey}`;
            const streetView360Url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;

            return (
              <div className="bg-slate-900 text-white rounded-2xl overflow-hidden border border-slate-800 shadow-md">
                <div className="relative h-44 sm:h-52 w-full bg-slate-950">
                  <img
                    src={personEyeLevelUrl}
                    alt={`${location.name} Ground Level Street View`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
                    <div>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-500 text-slate-950 shadow-xs">
                        📷 Eye-Level Ground View
                      </span>
                      <p className="text-xs text-slate-200 font-semibold mt-1">Ground view as if a person was standing right there</p>
                    </div>
                    <a
                      href={streetView360Url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition-colors shadow-sm shrink-0 flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open 360° Panorama ↗</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Connected Public Google Calendar Embed (if configured for Ghost/Public Location) */}
          {location.publicCalendarEmbedUrl && (
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-500" />
                  <span>Connected Public Schedule Calendar</span>
                </h4>
                <a
                  href={location.publicCalendarEmbedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                >
                  <span>Open Full Calendar</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <iframe
                src={location.publicCalendarEmbedUrl}
                title={`${location.name} Connected Public Google Calendar`}
                className="w-full h-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
              />
            </div>
          )}

          {/* Scheduled Food Truck Visits List */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-amber-500" />
                  Scheduled Food Truck Visits ({locSchedules.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Click any food truck visit to inspect full truck menu, spot details, and service hours.
                </p>
              </div>

              {calendarEvents.length > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadAllShifts}
                  className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline bg-indigo-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .ics Bundle</span>
                </button>
              )}
            </div>

            {locSchedules.length === 0 ? (
              <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
                <Clock className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No upcoming food truck stops scheduled yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Check back soon or explore other hubs.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {locSchedules.map(sched => {
                  const truck = trucks[sched.truckId];
                  const formattedDate = new Date(sched.date + 'T00:00:00').toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  });

                  const promoBadge = getActiveSpecialOfferLabel(truck, sched);

                  const eventData = {
                    title: `${truck ? truck.name : 'Food Truck'} at ${location.name}`,
                    description: `${truck ? truck.name : 'Food Truck'} (${truck?.cuisine || 'Food Truck'}) scheduled stop at ${location.name}. Address: ${location.address}`,
                    location: `${location.name}, ${location.address}`,
                    date: sched.date,
                    startTime: sched.startTime,
                    endTime: sched.endTime
                  };

                  return (
                    <div 
                      key={sched.id}
                      onClick={() => {
                        if (onSelectShift) {
                          onSelectShift(sched, truck || null, location);
                        }
                      }}
                      className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 hover:border-amber-400 rounded-2xl p-4 transition-all shadow-2xs hover:shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer group"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-2xl shrink-0 mt-0.5">
                          <TruckIcon className="w-5 h-5" />
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors flex items-center gap-1">
                              <span>{truck ? truck.name : 'Food Truck Stop'}</span>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                            </span>

                            {truck?.cuisine && (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                                {truck.cuisine}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                            <span className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                              <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                              {formattedDate}
                            </span>
                            <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                              <Clock className="w-3.5 h-3.5 text-amber-500" />
                              {sched.startTime} - {sched.endTime}
                            </span>
                            {sched.spotNumber && (
                              <span className="bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 px-1.5 py-0.5 rounded font-bold text-[11px]">
                                Spot #{sched.spotNumber}
                              </span>
                            )}
                          </div>

                          {promoBadge && (
                            <div className="mt-2 text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                              <Tag className="w-3 h-3" />
                              <span>{promoBadge}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Add to Calendar Button */}
                      <div className="shrink-0 self-end sm:self-center flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <span className="text-[11px] font-semibold text-slate-400">Click to view</span>
                        <AddToCalendarButton
                          event={eventData}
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

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
          <span>
            {isGhostLocation
              ? 'Community Listed Food Truck Hub · Public Schedule'
              : 'Official Food Truck Location Hub'}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {isClaimLocationOpen && (
        <ClaimListingModal
          isOpen={isClaimLocationOpen}
          onClose={() => setIsClaimLocationOpen(false)}
          targetType="location"
          targetId={location.id}
          targetName={location.name}
          targetCity={`${location.city || 'Seattle'}, ${location.state || 'WA'}`}
        />
      )}
    </div>,
    document.body
  );
}
