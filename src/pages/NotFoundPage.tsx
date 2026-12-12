import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Truck, Utensils, ArrowLeft, Compass } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[75vh] w-full flex items-center justify-center px-4 py-16 bg-[#FAFAF8] dark:bg-slate-950">
      <div className="max-w-xl w-full text-center space-y-8 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-3xl p-8 sm:p-12 shadow-sm">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-stone-950 dark:bg-amber-400 text-amber-400 dark:text-stone-950 flex items-center justify-center shadow-md">
          <Compass className="w-8 h-8" />
        </div>

        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
            404 · Page Not Found
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-stone-950 dark:text-white">
            This truck has moved to its next stop.
          </h1>
          <p className="text-sm sm:text-base text-stone-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            The link you followed may be outdated or mistyped. Jump back to live Puget Sound street spots, browse our food trucks, or request catering below.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <Link
            to="/catering"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-stone-950 text-sm font-bold transition-colors"
          >
            <Utensils className="w-4 h-4 shrink-0" />
            <span>Book Catering</span>
          </Link>
          <Link
            to="/locations"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-stone-900 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30 text-sm font-bold transition-colors"
          >
            <MapPin className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Live Spots</span>
          </Link>
          <Link
            to="/trucks"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-900 dark:text-white text-sm font-bold transition-colors"
          >
            <Truck className="w-4 h-4 shrink-0" />
            <span>Browse Trucks</span>
          </Link>
        </div>

        <div className="pt-2">
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Community Food Trucks Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
