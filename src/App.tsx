import { lazy, Suspense, useCallback, useEffect, useRef } from 'react';
import { AddressBar } from './components/chrome/AddressBar';
import { DesktopTabStrip } from './components/chrome/DesktopTabStrip';
import { MobileBottomBar } from './components/chrome/MobileBottomBar';
import { PageMenuPopover } from './components/chrome/PageMenuPopover';
import { QuickMenuSheet } from './components/chrome/QuickMenuSheet';
import { ClearDataModal } from './components/panels/ClearDataModal';
import { TabManager } from './components/panels/TabManager';
import { UserscriptPopupPopover } from './components/userscripts/UserscriptPopupPopover';
import { SearchOverlay } from './components/viewport/SearchOverlay';
import { WebViewport } from './components/viewport/WebViewport';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useBrowserStore } from './stores/useBrowserStore';

const AiAssistantPanel = lazy(() =>
  import('./components/panels/AiAssistantPanel').then((m) => ({ default: m.AiAssistantPanel })),
);
const AutomationPanel = lazy(() =>
  import('./components/panels/AutomationPanel').then((m) => ({ default: m.AutomationPanel })),
);

export default function App() {
  const settings = useBrowserStore((s) => s.settings);
  const toast = useBrowserStore((s) => s.toast);
  const dismissToast = useBrowserStore((s) => s.dismissToast);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);

  const addressInputRef = useRef<HTMLInputElement>(null);
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');

  useEffect(() => {
    const isDark =
      settings.theme === 'dark' || (settings.theme === 'system' && systemDark);
    document.documentElement.classList.toggle('dark', isDark);
  }, [settings.theme, systemDark]);

  useEffect(() => {
    document.documentElement.style.setProperty('--ifie-accent', settings.accentColor);
  }, [settings.accentColor]);

  const focusAddressBar = useCallback(() => {
    if (isDesktop) {
      addressInputRef.current?.focus();
      addressInputRef.current?.select();
    } else {
      setUiOverlay('searchOverlayOpen', true);
    }
  }, [isDesktop, setUiOverlay]);

  useKeyboardShortcuts(focusAddressBar);

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[var(--ifie-bg)] text-[var(--ifie-text)]">
      {/* Desktop Top Tab Strip */}
      {settings.showTabBar && <DesktopTabStrip />}

      {/* Top Address Bar (default on desktop, or mobile top mode) */}
      {(isDesktop || settings.addressBarPosition === 'top') && (
        <AddressBar inputRef={addressInputRef} />
      )}

      {/* Main Browser Workspace + Side Drawers */}
      <main className="flex-1 min-h-0 flex overflow-hidden relative">
        <WebViewport />

        <Suspense fallback={null}>
          <AiAssistantPanel />
          <AutomationPanel />
        </Suspense>
      </main>

      {/* Optional Mobile Bottom Address Bar */}
      {!isDesktop && settings.addressBarPosition === 'bottom' && (
        <AddressBar inputRef={addressInputRef} />
      )}

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomBar />

      {/* Modal Overlays & Sheets */}
      <TabManager />
      <PageMenuPopover />
      <QuickMenuSheet />
      <UserscriptPopupPopover />
      <SearchOverlay />
      <ClearDataModal />

      {/* Toast Banner */}
      {toast && (
        <div className="no-print fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-[60] max-w-sm w-[calc(100%-2rem)]">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xl text-xs font-medium">
            <span className="truncate">{toast.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismissToast();
                  }}
                  className="font-semibold underline"
                  style={{ color: 'var(--ifie-accent)' }}
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                className="opacity-70 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
