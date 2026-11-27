import React from 'react';

export function SkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
      aria-busy="true"
      aria-label="Loading saved items"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden animate-pulse"
        >
          <div className="aspect-16/10 bg-slate-100 dark:bg-slate-800/80" />
          <div className="p-4 space-y-2.5">
            <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded-md w-3/4" />
            <div className="h-3 bg-slate-100/80 dark:bg-slate-800/60 rounded-md w-full" />
            <div className="pt-1 flex items-center justify-between">
              <div className="h-2.5 bg-slate-100/80 dark:bg-slate-800/60 rounded-md w-1/3" />
              <div className="h-2.5 bg-slate-100/80 dark:bg-slate-800/60 rounded-md w-1/5" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
