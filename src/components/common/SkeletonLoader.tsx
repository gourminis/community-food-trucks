import React from 'react';

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      className={`animate-pulse bg-slate-200/80 dark:bg-slate-800/80 rounded-xl ${className}`}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-4 animate-pulse">
      {/* Cover / Image placeholder */}
      <div className="h-44 bg-slate-200/80 dark:bg-slate-800 rounded-2xl w-full relative overflow-hidden">
        <div className="absolute top-3 right-3 h-8 w-8 bg-slate-300/80 dark:bg-slate-700 rounded-full" />
      </div>

      {/* Content lines */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between">
          <div className="h-5 bg-slate-200/80 dark:bg-slate-800 rounded-lg w-2/3" />
          <div className="h-4 bg-slate-200/80 dark:bg-slate-800 rounded-md w-12" />
        </div>
        <div className="h-3.5 bg-slate-200/70 dark:bg-slate-800/70 rounded-md w-1/2" />
        <div className="h-3 bg-slate-200/60 dark:bg-slate-800/60 rounded-md w-full" />
        <div className="h-3 bg-slate-200/60 dark:bg-slate-800/60 rounded-md w-4/5" />
      </div>

      {/* Footer details */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
        <div className="h-4 bg-slate-200/70 dark:bg-slate-800/70 rounded-md w-1/3" />
        <div className="h-8 bg-slate-200/80 dark:bg-slate-800 rounded-xl w-24" />
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 6, cols = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3' }: { count?: number; cols?: string }) {
  return (
    <div className={`grid ${cols} gap-6`}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonLocationCard key={i} />
      ))}
    </div>
  );
}

export function SkeletonHeader() {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 animate-pulse">
      <div className="flex items-center gap-2">
        <div className="h-5 w-28 bg-amber-500/20 rounded-full" />
        <div className="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded-md" />
      </div>
      <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-xl w-72 max-w-full" />
      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-full max-w-xl" />
    </div>
  );
}

export function SkeletonSearchRadar() {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 bg-amber-500/20 rounded-xl" />
          <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded-lg w-48" />
        </div>
        <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded-full w-32" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-8 h-14 bg-slate-100 dark:bg-slate-800 rounded-2xl" />
        <div className="lg:col-span-4 h-14 bg-amber-500/20 rounded-2xl" />
      </div>
    </div>
  );
}

export function SkeletonMapBanner() {
  return (
    <div className="bg-slate-200/70 dark:bg-slate-800/70 rounded-3xl h-80 sm:h-96 w-full animate-pulse border border-slate-200 dark:border-slate-800 flex flex-col justify-between p-6">
      <div className="flex justify-between items-start">
        <div className="h-7 bg-slate-300/70 dark:bg-slate-700/70 rounded-lg w-48" />
        <div className="h-9 bg-slate-300/70 dark:bg-slate-700/70 rounded-xl w-28" />
      </div>
      <div className="flex gap-3">
        <div className="h-10 bg-slate-300/70 dark:bg-slate-700/70 rounded-xl w-32" />
        <div className="h-10 bg-slate-300/70 dark:bg-slate-700/70 rounded-xl w-32" />
      </div>
    </div>
  );
}

export function SkeletonLocationCard() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4 animate-pulse">
      <div className="h-40 bg-slate-100 dark:bg-slate-800 rounded-2xl w-full relative overflow-hidden">
        <div className="absolute top-3 left-3 h-6 w-20 bg-slate-200 dark:bg-slate-700 rounded-full" />
        <div className="absolute top-3 right-3 h-8 w-8 bg-slate-200 dark:bg-slate-700 rounded-full" />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded-lg w-3/4" />
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-12" />
        </div>
        <div className="h-3.5 bg-slate-150 dark:bg-slate-800/80 rounded-md w-1/2" />
      </div>

      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-md w-full" />
        <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-md w-4/5" />
      </div>

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-28" />
        <div className="h-8 bg-amber-500/20 rounded-xl w-24" />
      </div>
    </div>
  );
}

export function SkeletonMapComponent({ height = '500px' }: { height?: string }) {
  return (
    <div 
      style={{ height }}
      className="bg-slate-100 dark:bg-slate-850 rounded-3xl border border-slate-200 dark:border-slate-800 w-full animate-pulse relative overflow-hidden flex flex-col justify-between p-6"
    >
      {/* Map Control Header Overlay */}
      <div className="flex items-center justify-between relative z-10">
        <div className="h-10 w-48 bg-slate-200 dark:bg-slate-700 rounded-2xl" />
        <div className="flex gap-2">
          <div className="h-10 w-10 bg-slate-200 dark:bg-slate-700 rounded-2xl" />
          <div className="h-10 w-10 bg-slate-200 dark:bg-slate-700 rounded-2xl" />
        </div>
      </div>

      {/* Simulated Map Pins */}
      <div className="absolute inset-0 flex items-center justify-center gap-16 pointer-events-none opacity-40">
        <div className="h-10 w-10 bg-amber-500/40 rounded-full animate-bounce" />
        <div className="h-12 w-12 bg-emerald-500/40 rounded-full animate-bounce [animation-delay:200ms]" />
        <div className="h-8 w-8 bg-indigo-500/40 rounded-full animate-bounce [animation-delay:400ms]" />
      </div>

      {/* Map Footer Bar Overlay */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="h-8 w-64 bg-slate-200 dark:bg-slate-700 rounded-xl" />
        <div className="h-8 w-24 bg-slate-200 dark:bg-slate-700 rounded-xl" />
      </div>
    </div>
  );
}

export function SkeletonCalendarComponent() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-6 animate-pulse">
      {/* Month Navigation */}
      <div className="flex items-center justify-between">
        <div className="h-8 w-44 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        <div className="flex gap-2">
          <div className="h-9 w-9 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-9 w-9 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        </div>
      </div>

      {/* Days of Week Header */}
      <div className="grid grid-cols-7 gap-2 text-center border-b border-slate-100 dark:border-slate-800 pb-3">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md mx-auto w-10" />
        ))}
      </div>

      {/* Month Days Grid */}
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 28 }).map((_, i) => (
          <div key={i} className="h-20 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-2 border border-slate-100 dark:border-slate-800 space-y-2">
            <div className="h-3 w-5 bg-slate-200 dark:bg-slate-700 rounded-md" />
            {i % 3 === 0 && <div className="h-4 bg-amber-500/20 rounded-md w-full" />}
            {i % 5 === 0 && <div className="h-4 bg-indigo-500/20 rounded-md w-3/4" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonLedgerComponent() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 animate-pulse">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        <div className="h-8 w-32 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      </div>

      {/* Ledger Rows */}
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1">
              <div className="h-10 w-10 bg-slate-200 dark:bg-slate-700 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded-md w-1/3" />
                <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-md w-1/4" />
              </div>
            </div>
            <div className="h-6 w-24 bg-slate-200 dark:bg-slate-700 rounded-lg" />
            <div className="h-8 w-20 bg-amber-500/20 rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
