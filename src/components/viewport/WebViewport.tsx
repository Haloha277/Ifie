import {
  AlertTriangle,
  BookOpen,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Info,
  Plus,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { getAndroidWebViewPlugin, setAndroidActiveTabId } from '../../engines/AndroidWebViewAdapter';
import { runEnabledExtensionInsights } from '../../services/extensionRuntime';
import { doesScriptMatchUrl } from '../../services/userscriptMatcher';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { useUserscriptStore } from '../../stores/useUserscriptStore';
import { isInternalUrl } from '../../utils/url';
import { FindInPageBar } from './FindInPageBar';
import { HomePage } from './HomePage';

const BookmarksPanel = lazy(() =>
  import('../panels/BookmarksPanel').then((m) => ({ default: m.BookmarksPanel })),
);
const HistoryPanel = lazy(() =>
  import('../panels/HistoryPanel').then((m) => ({ default: m.HistoryPanel })),
);
const DownloadsPanel = lazy(() =>
  import('../panels/DownloadsPanel').then((m) => ({ default: m.DownloadsPanel })),
);
const OfflinePagesPanel = lazy(() =>
  import('../panels/OfflinePagesPanel').then((m) => ({ default: m.OfflinePagesPanel })),
);
const SettingsPanel = lazy(() =>
  import('../panels/SettingsPanel').then((m) => ({ default: m.SettingsPanel })),
);
const ExtensionsPanel = lazy(() =>
  import('../panels/ExtensionsPanel').then((m) => ({ default: m.ExtensionsPanel })),
);
const AutomationPanel = lazy(() =>
  import('../panels/AutomationPanel').then((m) => ({ default: m.AutomationPanel })),
);
const VpnPanel = lazy(() =>
  import('../panels/VpnPanel').then((m) => ({ default: m.VpnPanel })),
);
const UserscriptsPanel = lazy(() =>
  import('../userscripts/UserscriptsPanel').then((m) => ({ default: m.UserscriptsPanel })),
);

function highlightText(text: string, query: string) {
  if (!query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={idx} className="bg-amber-400/40 text-inherit rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function WebViewport() {
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const settings = useBrowserStore((s) => s.settings);
  const extensions = useBrowserStore((s) => s.extensions);
  const findQuery = useBrowserStore((s) => s.findQuery);

  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const createTab = useBrowserStore((s) => s.createTab);
  const reloadTab = useBrowserStore((s) => s.reloadTab);
  const switchTabRenderMode = useBrowserStore((s) => s.switchTabRenderMode);
  const saveCurrentPageOffline = useBrowserStore((s) => s.saveCurrentPageOffline);
  const openAiWithPrompt = useBrowserStore((s) => s.openAiWithPrompt);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const nativePlugin = getAndroidWebViewPlugin();
  const nativeViewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!nativePlugin || isInternalUrl(activeTab.url) || activeTab.renderMode !== 'iframe' || !activeTab.frameAllowed || Boolean(activeTab.error)) return;
    let disposed = false;
    const updateBounds = () => {
      const element = nativeViewportRef.current;
      if (!element || disposed) return;
      const rect = element.getBoundingClientRect();
      void nativePlugin.setViewport({
        tabId: activeTab.id,
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        visible: rect.width > 0 && rect.height > 0 && document.visibilityState === 'visible',
      });
    };
    setAndroidActiveTabId(activeTab.id);
    void nativePlugin.setActiveTab({ tabId: activeTab.id }).then(updateBounds).catch(() => undefined);
    let removePopupListener: (() => void) | undefined;
    let removeUserscriptListener: (() => void) | undefined;
    let removeLoadingListener: (() => void) | undefined;
    let removeProgressListener: (() => void) | undefined;
    let removeNavigationListener: (() => void) | undefined;
    void nativePlugin.addListener('popupRequested', ({ url }) => {
      if (url) createTab({ url });
    }).then((listener) => {
      if (disposed) void listener.remove();
      else removePopupListener = () => { void listener.remove(); };
    }).catch(() => undefined);
    void nativePlugin.addListener('userscriptOpenTab', ({ url, active }) => {
      if (url) createTab({ url, background: !active });
    }).then((listener) => {
      if (disposed) void listener.remove();
      else removeUserscriptListener = () => { void listener.remove(); };
    }).catch(() => undefined);
    void nativePlugin.addListener('loadingState', (event) => {
      if (event.tabId !== activeTab.id) return;
      const state = useBrowserStore.getState();
      useBrowserStore.setState({
        tabs: state.tabs.map((tab) => tab.id === event.tabId
          ? { ...tab, isLoading: event.progress < 100, loadProgress: event.progress }
          : tab),
      });
    }).then((listener) => {
      if (disposed) void listener.remove();
      else removeLoadingListener = () => { void listener.remove(); };
    }).catch(() => undefined);
    void nativePlugin.addListener('loadingProgress', (event) => {
      if (event.tabId !== activeTab.id) return;
      const state = useBrowserStore.getState();
      useBrowserStore.setState({
        tabs: state.tabs.map((tab) => tab.id === event.tabId
          ? { ...tab, isLoading: event.progress < 100, loadProgress: event.progress }
          : tab),
      });
    }).then((listener) => {
      if (disposed) void listener.remove();
      else removeProgressListener = () => { void listener.remove(); };
    }).catch(() => undefined);
    void nativePlugin.addListener('navigationChanged', (event) => {
      if (event.tabId !== activeTab.id) return;
      const state = useBrowserStore.getState();
      useBrowserStore.setState({
        tabs: state.tabs.map((tab) => tab.id === event.tabId
          ? { ...tab, url: event.url, title: event.title || tab.title, isHttps: event.url.startsWith('https://'), isLoading: false, loadProgress: 100 }
          : tab),
      });
    }).then((listener) => {
      if (disposed) void listener.remove();
      else removeNavigationListener = () => { void listener.remove(); };
    }).catch(() => undefined);
    const element = nativeViewportRef.current;
    const observer = element && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateBounds) : null;
    if (element && observer) observer.observe(element);
    window.addEventListener('resize', updateBounds);
    window.addEventListener('scroll', updateBounds, true);
    document.addEventListener('visibilitychange', updateBounds);
    updateBounds();
    return () => {
      disposed = true;
      removePopupListener?.();
      removeUserscriptListener?.();
      removeLoadingListener?.();
      removeProgressListener?.();
      removeNavigationListener?.();
      observer?.disconnect();
      window.removeEventListener('resize', updateBounds);
      window.removeEventListener('scroll', updateBounds, true);
      document.removeEventListener('visibilitychange', updateBounds);
      void nativePlugin.setViewport({ tabId: activeTab.id, left: 0, top: 0, width: 0, height: 0, visible: false });
    };
  }, [nativePlugin, activeTab.id, activeTab.url, activeTab.renderMode, activeTab.frameAllowed, activeTab.error]);

  const matchCount = useMemo(() => {
    if (!findQuery.trim() || !activeTab.readerData) return 0;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = activeTab.readerData.textContent.match(new RegExp(escaped, 'gi'));
    return matches ? matches.length : 0;
  }, [findQuery, activeTab.readerData]);

  const extensionInsights = useMemo(
    () => runEnabledExtensionInsights(extensions, activeTab.readerData),
    [extensions, activeTab.readerData],
  );

  const nightTintActive = useMemo(
    () => extensions.some((e) => e.id === 'ifie-night-tint' && e.enabled),
    [extensions],
  );

  const userscripts = useUserscriptStore((s) => s.scripts);
  const userscriptSettings = useUserscriptStore((s) => s.settings);
  const setUserscriptPopupOpen = useUserscriptStore((s) => s.setPopupOpen);

  const matchedUserscriptCount = useMemo(() => {
    if (isInternalUrl(activeTab.url) || !userscriptSettings.globalEnabled || !userscriptSettings.enableInjection) {
      return 0;
    }
    return userscripts.filter((sc) => doesScriptMatchUrl(sc, activeTab.url)).length;
  }, [activeTab.url, userscripts, userscriptSettings.globalEnabled, userscriptSettings.enableInjection]);

  if (isInternalUrl(activeTab.url)) {
    const renderInternal = () => {
      switch (activeTab.url) {
        case 'ifie://bookmarks':
          return <BookmarksPanel />;
        case 'ifie://history':
          return <HistoryPanel />;
        case 'ifie://downloads':
          return <DownloadsPanel />;
        case 'ifie://offline':
          return <OfflinePagesPanel />;
        case 'ifie://settings':
          return <SettingsPanel />;
        case 'ifie://extensions':
          return <ExtensionsPanel />;
        case 'ifie://userscripts':
          return <UserscriptsPanel />;
        case 'ifie://automation':
          return <AutomationPanel />;
        case 'ifie://vpn':
          return <VpnPanel />;
        case 'ifie://home':
        default:
          return <HomePage isPrivateTab={activeTab.isPrivate} />;
      }
    };

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-sm text-zinc-500">
              Loading view...
            </div>
          }
        >
          {renderInternal()}
        </Suspense>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-[#111115]">
      <FindInPageBar
        matchCount={matchCount}
        activeMatch={activeMatchIdx}
        onPrev={() =>
          setActiveMatchIdx((i) => (matchCount > 0 ? (i - 1 + matchCount) % matchCount : 0))
        }
        onNext={() => setActiveMatchIdx((i) => (matchCount > 0 ? (i + 1) % matchCount : 0))}
      />

      {/* Engine Status & Mode Switch Strip */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-zinc-100 dark:bg-[#16161C] border-b border-zinc-200 dark:border-white/[0.06] text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {activeTab.renderMode === 'offline' ? (
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              Offline Snapshot
            </span>
          ) : activeTab.frameAllowed ? (
            <span className="text-zinc-600 dark:text-zinc-300 font-medium">
              {activeTab.renderMode === 'iframe' ? 'Live Frame' : 'Safe Reader View'}
            </span>
          ) : (
            <span className="text-amber-600 dark:text-amber-400 font-medium inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Safe Reader View · Site restricts iframe embedding on Web
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {matchedUserscriptCount > 0 && (
            <button
              type="button"
              onClick={() => setUserscriptPopupOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-[#7C5CFF]/15 border border-[#7C5CFF]/30 text-[#B49DFF] hover:bg-[#7C5CFF]/25 inline-flex items-center gap-1.5 tabular-nums"
            >
              <FileCode2 className="w-3 h-3" />
              <span>{matchedUserscriptCount} Script</span>
            </button>
          )}
          {activeTab.frameAllowed && activeTab.renderMode !== 'offline' && (
            <button
              type="button"
              onClick={() =>
                void switchTabRenderMode(
                  activeTab.id,
                  activeTab.renderMode === 'iframe' ? 'reader' : 'iframe',
                )
              }
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#22222B] border border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-3 h-3" />
              <span>{activeTab.renderMode === 'iframe' ? 'Reader View' : 'Live Frame'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              openAiWithPrompt(`Summarize and explain the main points of ${activeTab.title}`)
            }
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#22222B] border border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3 h-3" style={{ color: 'var(--ifie-accent)' }} />
            <span>Summarize</span>
          </button>

          <a
            href={activeTab.url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#22222B] border border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3 h-3" />
            <span className="hidden sm:inline">Open Direct</span>
          </a>
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab.error && !activeTab.readerData ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-zinc-50 dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08] p-6 space-y-4 text-center">
            <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Could Not Load Page
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 break-words">
                {activeTab.error}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void reloadTab(activeTab.id)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--ifie-accent)' }}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <a
                href={activeTab.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl text-xs font-medium bg-zinc-200 dark:bg-white/10 text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Direct</span>
              </a>
            </div>
          </div>
        </div>
      ) : activeTab.renderMode === 'iframe' && activeTab.frameAllowed ? (
        <div
          className="flex-1 min-h-0 relative overflow-hidden bg-white"
          style={{
            filter: nightTintActive || activeTab.darkWebOverride ? 'brightness(0.88) contrast(1.04)' : undefined,
          }}
        >
          {nativePlugin ? (
            <div ref={nativeViewportRef} className="w-full h-full" aria-label="Native Android WebView" />
          ) : (
            <iframe
              key={`${activeTab.id}-${activeTab.url}`}
              src={activeTab.url}
              title={activeTab.title}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              referrerPolicy="no-referrer"
              className="w-full h-full border-0 origin-top-left"
              style={
                activeTab.zoomLevel !== 100
                  ? {
                      transform: `scale(${activeTab.zoomLevel / 100})`,
                      width: `${10000 / activeTab.zoomLevel}%`,
                      height: `${10000 / activeTab.zoomLevel}%`,
                    }
                  : undefined
              }
            />
          )}
        </div>
      ) : (
        /* Safe Reader / Extracted View */
        <div
          className="flex-1 overflow-y-auto px-4 py-6 md:py-10"
          style={{ fontSize: `${(settings.fontScale / 100) * (activeTab.zoomLevel / 100)}rem` }}
        >
          <article className="max-w-3xl mx-auto space-y-6">
            {!activeTab.frameAllowed && activeTab.frameBlockReason && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    Web Frame Restriction ({activeTab.frameBlockReason})
                  </div>
                  <p className="opacity-85">
                    IFIE Web Engine switched to Safe Reader extraction. On Android APK, native WebView renders the full interactive page locally.
                  </p>
                </div>
                <a
                  href={activeTab.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in System Tab</span>
                </a>
              </div>
            )}

            {activeTab.isLoading && !activeTab.readerData ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-8 w-3/4 rounded-lg bg-zinc-200 dark:bg-white/10" />
                <div className="h-4 w-1/2 rounded-lg bg-zinc-200 dark:bg-white/10" />
                <div className="h-32 w-full rounded-xl bg-zinc-200 dark:bg-white/10" />
              </div>
            ) : activeTab.readerData ? (
              <>
                <header className="space-y-2 pb-5 border-b border-zinc-200 dark:border-white/[0.08]">
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <Globe className="w-3.5 h-3.5" />
                    <span className="truncate">{activeTab.readerData.url}</span>
                    <span>·</span>
                    <span className="tabular-nums whitespace-nowrap">
                      {activeTab.readerData.wordCount} words · {activeTab.readerData.readingTimeMinutes} min read
                    </span>
                  </div>
                  <h1 className="font-display text-2xl md:text-3xl font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                    {highlightText(activeTab.readerData.title, findQuery)}
                  </h1>
                  {activeTab.readerData.description && (
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {highlightText(activeTab.readerData.description, findQuery)}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void saveCurrentPageOffline()}
                      className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-white/[0.07] text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save Offline</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAiWithPrompt('Summarize this article and list 5 key takeaways.')}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-white inline-flex items-center gap-1.5"
                      style={{ backgroundColor: 'var(--ifie-accent)' }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask AI About Page</span>
                    </button>
                  </div>
                </header>

                {activeTab.readerData.isJson && activeTab.readerData.jsonPreview ? (
                  <pre className="p-4 rounded-2xl bg-zinc-100 dark:bg-[#18181F] border border-zinc-200 dark:border-white/[0.08] font-mono-code text-xs overflow-x-auto text-zinc-800 dark:text-zinc-200">
                    {activeTab.readerData.jsonPreview}
                  </pre>
                ) : (
                  <div className="space-y-4 text-[15px] leading-7 text-zinc-800 dark:text-zinc-200">
                    {activeTab.readerData.headings.slice(0, 6).map((h, i) => (
                      <h2
                        key={i}
                        className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100 pt-2"
                      >
                        {highlightText(h.text, findQuery)}
                      </h2>
                    ))}

                    {activeTab.readerData.paragraphs.length > 0 ? (
                      activeTab.readerData.paragraphs.map((p, idx) => (
                        <p key={idx} className="leading-relaxed">
                          {highlightText(p, findQuery)}
                        </p>
                      ))
                    ) : (
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {highlightText(activeTab.readerData.textContent, findQuery)}
                      </p>
                    )}
                  </div>
                )}

                {/* Extracted Links with New Tab & Background Tab Actions */}
                {activeTab.readerData.links.length > 0 && (
                  <section className="pt-6 border-t border-zinc-200 dark:border-white/[0.08] space-y-3">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Extracted Page Links ({activeTab.readerData.links.length})
                    </h3>
                    <div className="divide-y divide-zinc-200/70 dark:divide-white/[0.06] rounded-2xl border border-zinc-200 dark:border-white/[0.08] overflow-hidden">
                      {activeTab.readerData.links.slice(0, 20).map((link, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 bg-zinc-50/70 dark:bg-[#16161C]"
                        >
                          <button
                            type="button"
                            onClick={() => void navigateTo(link.href)}
                            className="text-left min-w-0 flex-1 hover:underline"
                          >
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {link.text}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">{link.href}</div>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => createTab({ url: link.href })}
                              title="Open in new tab"
                              className="px-2 py-1 rounded-md text-[11px] bg-zinc-200/70 dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 hover:opacity-90"
                            >
                              New Tab
                            </button>
                            <button
                              type="button"
                              onClick={() => createTab({ url: link.href, background: true })}
                              title="Open in background tab"
                              className="w-7 h-7 rounded-md flex items-center justify-center bg-zinc-200/70 dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Extension Insights */}
                {extensionInsights.map((ins) => (
                  <section
                    key={ins.extensionId}
                    className="p-4 rounded-2xl bg-zinc-100/80 dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.07] space-y-2"
                  >
                    <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                      {ins.title}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {ins.items.map((it) => (
                        <div key={it.label} className="min-w-0">
                          <div className="text-[11px] text-zinc-500">{it.label}</div>
                          <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                            {it.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </>
            ) : null}
          </article>
        </div>
      )}
    </div>
  );
}
