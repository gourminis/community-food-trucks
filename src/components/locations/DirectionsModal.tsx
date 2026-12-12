import React from 'react';
import { MapPin, Navigation, X, ExternalLink } from 'lucide-react';

interface DirectionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  locationName?: string;
  address?: string;
  lat?: number;
  lng?: number;
}

export function DirectionsModal({
  isOpen,
  onClose,
  locationName = 'Food Truck Location',
  address = '',
  lat,
  lng
}: DirectionsModalProps) {
  if (!isOpen) return null;

  const encodedDestination = lat && lng 
    ? `${lat},${lng}`
    : encodeURIComponent(`${locationName} ${address}`.trim());

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodedDestination}`;
  const appleMapsUrl = `https://maps.apple.com/?daddr=${encodedDestination}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-sm w-full space-y-5 shadow-2xl animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 font-black text-slate-900 dark:text-white text-base">
            <div className="p-2 bg-amber-500 text-slate-950 rounded-xl">
              <Navigation className="w-5 h-5" />
            </div>
            <span>Open Directions In</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Location Info */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-1">
          <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
            <MapPin className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate">{locationName}</span>
          </div>
          {address && (
            <p className="text-xs text-slate-500 dark:text-slate-400 pl-5 line-clamp-2">
              {address}
            </p>
          )}
        </div>

        {/* Option Buttons */}
        <div className="space-y-3 pt-1">
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold rounded-2xl text-sm transition-all flex items-center justify-between shadow-md hover:shadow-lg hover:scale-[1.01] active:scale-98 cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <span className="text-lg">🗺️</span>
              <span className="font-black">Google Maps</span>
            </div>
            <ExternalLink className="w-4 h-4 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </a>

          <a
            href={appleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white font-extrabold rounded-2xl text-sm transition-all flex items-center justify-between border border-slate-800 shadow-md hover:shadow-lg hover:scale-[1.01] active:scale-98 cursor-pointer group dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            <div className="flex items-center gap-3">
              <span className="text-lg">🍎</span>
              <span className="font-black">Apple Maps</span>
            </div>
            <ExternalLink className="w-4 h-4 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </a>
        </div>

        {/* Dismiss Button */}
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
