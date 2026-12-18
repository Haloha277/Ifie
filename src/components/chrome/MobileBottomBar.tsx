import { ArrowLeft, ArrowRight, Home, Menu, Plus, Sparkles } from 'lucide-react';
import { useBrowserStore } from '../../stores/useBrowserStore';

export function MobileBottomBar() {
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const goBack = useBrowserStore((s) => s.goBack);
  const goForward = useBrowserStore((s) => s.goForward);
  const goHome = useBrowserStore((s) => s.goHome);
  const createTab = useBrowserStore((s) => s.createTab);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const canGoBack = activeTab.historyIndex > 0;
  const canGoForward = activeTab.historyIndex < activeTab.historyStack.length - 1;
  const isHome = activeTab.url === 'ifie://home';

  return (
    <nav
      aria-label="Mobile browser navigation"
      className="no-print md:hidden grid grid-cols-5 items-center h-[52px] px-2 bg-white/95 dark:bg-[#141419]/95 backdrop-blur-md border-t border-zinc-200 dark:border-white/[0.08] shrink-0"
    >
      <button
        type="button"
        onClick={() => void goBack()}
        disabled={!canGoBack}
        aria-label="Back"
        className="h-11 flex items-center justify-center text-zinc-700 dark:text-zinc-200 disabled:opacity-25 active:scale-95 transition-transform"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={() => void goForward()}
        disabled={!canGoForward}
        aria-label="Forward"
        className="h-11 flex items-center justify-center text-zinc-700 dark:text-zinc-200 disabled:opacity-25 active:scale-95 transition-transform"
      >
        <ArrowRight className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={() => (isHome ? setUiOverlay('aiDrawerOpen', true) : createTab())}
        aria-label={isHome ? 'Ask IFIE AI' : 'New Tab'}
        className="h-11 flex items-center justify-center text-zinc-800 dark:text-zinc-100 active:scale-95 transition-transform"
      >
        {isHome ? (
          <Sparkles className="w-5 h-5" style={{ color: 'var(--ifie-accent)' }} />
        ) : (
          <Plus className="w-5 h-5" />
        )}
      </button>

      <button
        type="button"
        onClick={() => setUiOverlay('tabManagerOpen', true)}
        aria-label={`Open tab switcher (${tabs.length} tabs)`}
        className="h-11 flex items-center justify-center active:scale-95 transition-transform"
      >
        <span
          className={`w-6 h-6 rounded-md border-2 flex items-center justify-center text-[11px] font-bold tabular-nums ${
            activeTab.isPrivate
              ? 'border-violet-500 text-violet-400'
              : 'border-zinc-700 dark:border-zinc-200 text-zinc-800 dark:text-zinc-100'
          }`}
        >
          {tabs.length}
        </span>
      </button>

      <button
        type="button"
        onClick={() => setUiOverlay('quickMenuOpen', true)}
        aria-label="Open IFIE menu"
        className="h-11 flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
      >
        {isHome ? <Menu className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {/* Keep Home accessible on long press or quick menu */}
      <span className="sr-only">
        <button type="button" onClick={() => void goHome()}>
          <Home className="w-4 h-4" />
        </button>
      </span>
    </nav>
  );
}
