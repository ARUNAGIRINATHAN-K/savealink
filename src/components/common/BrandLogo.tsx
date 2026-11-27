import React from 'react';

interface BrandLogoProps {
  collapsed?: boolean;
  size?: 'sm' | 'md';
}

export function BrandLogo({ collapsed = false, size = 'md' }: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${iconDim} rounded-lg bg-indigo-600 dark:bg-indigo-500 flex items-center justify-center shrink-0 shadow-xs`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 text-white" fill="none">
          <path
            d="M6.5 4.75A2.25 2.25 0 0 1 8.75 2.5h6.5a2.25 2.25 0 0 1 2.25 2.25v15.46a.55.55 0 0 1-.88.44L12 17.1l-4.62 3.55a.55.55 0 0 1-.88-.44V4.75Z"
            fill="currentColor"
          />
          <path
            d="M10.25 9.75a1.75 1.75 0 0 1 1.75-1.75h.5a1.75 1.75 0 1 1 0 3.5H12a1.75 1.75 0 0 1-1.75-1.75Z"
            fill="#4F46E5"
          />
        </svg>
      </div>
      {!collapsed && (
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          savealink
        </span>
      )}
    </div>
  );
}
