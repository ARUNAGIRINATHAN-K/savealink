import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bookmark,
  Clock,
  FolderOpen,
  Image as ImageIcon,
  LayoutDashboard,
  Link2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useLibrary } from '../../hooks/useLibrary';
import { BrandLogo } from '../common/BrandLogo';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSaveModal: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenSaveModal,
}: SidebarProps) {
  const { activeBookmarks, trashedBookmarks, collections } = useLibrary();

  const linksCount = activeBookmarks.filter((b) => b.kind === 'link').length;
  const imagesCount = activeBookmarks.filter((b) => b.kind === 'image').length;
  const favoritesCount = activeBookmarks.filter((b) => b.isFavorite).length;

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, count: undefined, end: true },
    { to: '/all', label: 'All Saved', icon: Bookmark, count: activeBookmarks.length },
    { to: '/links', label: 'Links', icon: Link2, count: linksCount },
    { to: '/images', label: 'Images', icon: ImageIcon, count: imagesCount },
    { to: '/collections', label: 'Collections', icon: FolderOpen, count: collections.length },
    { to: '/favorites', label: 'Favorites', icon: Star, count: favoritesCount },
    { to: '/recent', label: 'Recently Added', icon: Clock, count: undefined },
    { to: '/trash', label: 'Trash', icon: Trash2, count: trashedBookmarks.length },
    { to: '/settings', label: 'Settings', icon: Settings, count: undefined },
  ];

  const renderContent = (isMobileDrawer: boolean) => {
    const isCollapsed = isMobileDrawer ? false : collapsed;

    return (
      <div className="flex flex-col h-full bg-[#FCFCFD] dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800">
        <div
          className={`h-15 flex items-center border-b border-slate-200/70 dark:border-slate-800 px-4 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <NavLink
            to="/"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            aria-label="savealink home"
            className="focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-lg py-1"
          >
            <BrandLogo collapsed={isCollapsed} />
          </NavLink>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors ${
                isCollapsed ? 'hidden' : ''
              }`}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="px-3 pt-4 pb-3">
          {isCollapsed && !isMobileDrawer && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="w-full mb-2.5 p-2.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenSaveModal();
              if (isMobileDrawer) onCloseMobile();
            }}
            aria-label="Save new bookmark or image"
            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white font-medium text-sm transition-all duration-150 shadow-[0_1px_2px_rgba(79,70,229,0.25)] ${
              isCollapsed ? 'p-2.5' : 'px-4 py-2.5 min-h-[42px]'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="whitespace-nowrap">Save New</span>}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-1 space-y-0.5" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={isMobileDrawer ? onCloseMobile : undefined}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center rounded-xl text-[13.5px] transition-all duration-150 ${
                    isCollapsed
                      ? 'justify-center px-2 py-2.5'
                      : isMobileDrawer
                        ? 'justify-between px-3 py-2.5 min-h-[44px]'
                        : 'justify-between px-3 py-2'
                  } ${
                    isActive
                      ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-white font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.05)] border border-slate-200/80 dark:border-slate-700/80'
                      : 'text-slate-600 dark:text-slate-300 font-medium border border-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                      {!isCollapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                    </span>
                    {!isCollapsed && item.count !== undefined && (
                      <span
                        className={`text-xs font-mono tabular-nums ml-2 ${
                          isActive
                            ? 'text-indigo-600 dark:text-indigo-400 font-medium'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {!isCollapsed && (
          <div className="p-4 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <p className="font-medium text-slate-700 dark:text-slate-300">Local-first library</p>
            <p className="mt-0.5 leading-relaxed text-slate-500 dark:text-slate-400">
              Saved privately on this device. No account needed.
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
}
