import {
  Layers,
  Pin,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { isInternalUrl } from '../../utils/url';
import { IfieLogo } from '../icons/IfieLogo';
import { SiteFavicon } from '../icons/SiteFavicon';

export function DesktopTabStrip() {
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const closedTabs = useBrowserStore((s) => s.closedTabs);
  const switchTab = useBrowserStore((s) => s.switchTab);
  const closeTab = useBrowserStore((s) => s.closeTab);
  const createTab = useBrowserStore((s) => s.createTab);
  const duplicateTab = useBrowserStore((s) => s.duplicateTab);
  const togglePinTab = useBrowserStore((s) => s.togglePinTab);
  const restoreClosedTab = useBrowserStore((s) => s.restoreClosedTab);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);

  return (
    <div className="no-print hidden md:flex items-center justify-between gap-2 px-3 pt-2 pb-1 bg-zinc-200/80 dark:bg-[#0D0D10] border-b border-zinc-300/70 dark:border-white/[0.06] select-none">
      <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setUiOverlay('tabManagerOpen', true)}
          title="Tab Overview"
          className="h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300/60 dark:hover:bg-white/[0.07] transition-colors whitespace-nowrap shrink-0"
        >
          <Layers className="w-3.5 h-3.5" />
          <span className="tabular-nums">{tabs.length}</span>
        </button>

        <div className="h-4 w-px bg-zinc-300 dark:bg-white/10 shrink-0 mx-0.5" />

        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              onClick={() => switchTab(tab.id)}
              onDoubleClick={() => duplicateTab(tab.id)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  switchTab(tab.id);
                }
              }}
              className={`group relative flex items-center gap-2 h-8 px-3 rounded-lg min-w-[130px] max-w-[220px] cursor-pointer transition-colors ${
                isActive
                  ? 'bg-white dark:bg-[#1E1E24] text-zinc-950 dark:text-zinc-50 shadow-sm border border-zinc-300/70 dark:border-white/[0.1]'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300/50 dark:hover:bg-white/[0.05] hover:text-zinc-900 dark:hover:text-zinc-200 border border-transparent'
              }`}
            >
              {isActive && (
                <span
                  className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full"
                  style={{ backgroundColor: tab.isPrivate ? '#7C5CFF' : 'var(--ifie-accent)' }}
                />
              )}

              {tab.isPrivate ? (
                <Shield className="w-3.5 h-3.5 text-violet-500 shrink-0" />
              ) : tab.isLoading ? (
                <span
                  className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent animate-spin shrink-0"
                  style={{ borderColor: 'var(--ifie-accent)', borderTopColor: 'transparent' }}
                />
              ) : isInternalUrl(tab.url) ? (
                <IfieLogo size={14} />
              ) : (
                <SiteFavicon url={tab.url} explicitFavicon={tab.favicon} size={14} />
              )}

              <span className="text-xs font-medium truncate flex-1">
                {tab.isSuspended ? `Zzz · ${tab.title}` : tab.title}
              </span>

              {tab.isPinned && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePinTab(tab.id);
                  }}
                  title="Unpin tab"
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
                >
                  <Pin className="w-3 h-3" />
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                aria-label={`Close ${tab.title}`}
                className="w-5 h-5 rounded-md flex items-center justify-center opacity-70 group-hover:opacity-100 hover:bg-zinc-200 dark:hover:bg-white/10 transition-opacity shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => createTab()}
          title="New Tab (Ctrl+T)"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300/60 dark:hover:bg-white/[0.07] hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {closedTabs.length > 0 && (
          <button
            type="button"
            onClick={restoreClosedTab}
            title="Restore recently closed tab (Ctrl+Shift+T)"
            className="h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300/60 dark:hover:bg-white/[0.07] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Reopen</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => createTab({ isPrivate: true })}
          title="New Private Tab"
          className="h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-300/60 dark:hover:bg-white/[0.07] transition-colors whitespace-nowrap shrink-0"
        >
          <Shield className="w-3.5 h-3.5 text-violet-500" />
          <span className="hidden lg:inline">Private</span>
        </button>

        <button
          type="button"
          onClick={() => setUiOverlay('aiDrawerOpen', true)}
          title="Open IFIE AI Assistant"
          className="h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 bg-zinc-300/70 dark:bg-white/[0.08] hover:bg-zinc-300 dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--ifie-accent)' }} />
          <span>IFIE AI</span>
        </button>
      </div>
    </div>
  );
}
