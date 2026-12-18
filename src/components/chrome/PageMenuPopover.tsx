import {
  BookOpen,
  Copy,
  Download,
  FileText,
  Home,
  Languages,
  Maximize2,
  Minus,
  Monitor,
  Plus,
  Printer,
  RotateCw,
  Search,
  Share2,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { isInternalUrl } from '../../utils/url';

export function PageMenuPopover() {
  const open = useBrowserStore((s) => s.pageMenuOpen);
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const bookmarks = useBrowserStore((s) => s.bookmarks);

  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const reloadTab = useBrowserStore((s) => s.reloadTab);
  const goHome = useBrowserStore((s) => s.goHome);
  const toggleCurrentPageBookmark = useBrowserStore((s) => s.toggleCurrentPageBookmark);
  const addBookmark = useBrowserStore((s) => s.addBookmark);
  const setTabZoom = useBrowserStore((s) => s.setTabZoom);
  const toggleTabDesktopMode = useBrowserStore((s) => s.toggleTabDesktopMode);
  const switchTabRenderMode = useBrowserStore((s) => s.switchTabRenderMode);
  const saveCurrentPageOffline = useBrowserStore((s) => s.saveCurrentPageOffline);
  const openAiWithPrompt = useBrowserStore((s) => s.openAiWithPrompt);
  const showToast = useBrowserStore((s) => s.showToast);

  if (!open) return null;

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const isInternal = isInternalUrl(activeTab.url);
  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);

  const close = () => setUiOverlay('pageMenuOpen', false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeTab.url);
      showToast('URL copied');
    } catch {
      showToast('Could not copy URL');
    }
    close();
  };

  const handleShare = async () => {
    close();
    if (navigator.share) {
      try {
        await navigator.share({ title: activeTab.title, url: activeTab.url });
        return;
      } catch {
        // Canceled
      }
    }
    await handleCopy();
  };

  const handleAddSpeedDial = () => {
    if (isInternal) return;
    addBookmark({
      title: activeTab.title,
      url: activeTab.url,
      folder: 'Speed Dial',
      isFavorite: true,
      favicon: activeTab.favicon,
    });
    close();
  };

  const handleFullscreen = () => {
    close();
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {
        showToast('Fullscreen unavailable in embedded view');
      });
    } else {
      void document.exitFullscreen?.();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end md:items-start justify-center md:justify-end bg-black/50 backdrop-blur-[2px] md:p-3 md:pt-14"
      onClick={close}
    >
      <div
        role="dialog"
        aria-label="Page tools menu"
        onClick={(e) => e.stopPropagation()}
        className="animate-ifie-sheet w-full md:w-[320px] max-h-[85vh] overflow-y-auto rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#1B1B22] border border-zinc-200 dark:border-white/[0.09] shadow-2xl p-3 space-y-1.5"
      >
        {/* Top Row: Reload, Share, Copy, Close */}
        <div className="grid grid-cols-4 gap-1.5 pb-2 border-b border-zinc-200 dark:border-white/[0.07]">
          <button
            type="button"
            onClick={() => {
              close();
              void reloadTab();
            }}
            className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <RotateCw className="w-4 h-4" />
            <span>Reload</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <Copy className="w-4 h-4" />
            <span>Copy</span>
          </button>

          <button
            type="button"
            onClick={() => {
              close();
              void goHome();
            }}
            className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>
        </div>

        {/* Bookmark & Speed Dial */}
        {!isInternal && (
          <>
            <button
              type="button"
              onClick={() => {
                toggleCurrentPageBookmark();
                close();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
            >
              <span className="flex items-center gap-3">
                <Star
                  className="w-4 h-4"
                  fill={isBookmarked ? 'var(--ifie-accent)' : 'none'}
                  style={isBookmarked ? { color: 'var(--ifie-accent)' } : undefined}
                />
                <span>{isBookmarked ? 'Remove bookmark' : 'Add bookmark'}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={handleAddSpeedDial}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
            >
              <Plus className="w-4 h-4" />
              <span>Pin to Speed Dial</span>
            </button>
          </>
        )}

        {/* Zoom Control Row (Reference Frame 098) */}
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04]">
          <span className="text-sm text-zinc-700 dark:text-zinc-200">Zoom level</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTabZoom(activeTab.id, activeTab.zoomLevel - 10)}
              aria-label="Zoom out"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-white/10"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-12 text-center text-xs font-semibold tabular-nums">
              {activeTab.zoomLevel}%
            </span>
            <button
              type="button"
              onClick={() => setTabZoom(activeTab.id, activeTab.zoomLevel + 10)}
              aria-label="Zoom in"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-white/10"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Desktop Site Toggle */}
        <button
          type="button"
          onClick={() => {
            void toggleTabDesktopMode(activeTab.id);
            close();
          }}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
        >
          <span className="flex items-center gap-3">
            <Monitor className="w-4 h-4" />
            <span>Desktop site</span>
          </span>
          <span
            className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
              activeTab.desktopMode ? '' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
            style={activeTab.desktopMode ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
          >
            <span
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                activeTab.desktopMode ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </span>
        </button>

        {/* Switch Reader / Live Frame Mode */}
        {!isInternal && (
          <button
            type="button"
            onClick={() => {
              const targetMode = activeTab.renderMode === 'reader' ? 'iframe' : 'reader';
              void switchTabRenderMode(activeTab.id, targetMode);
              close();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            <span className="flex items-center gap-3">
              <BookOpen className="w-4 h-4" />
              <span>
                {activeTab.renderMode === 'reader' ? 'Switch to Live Frame' : 'Open Reader View'}
              </span>
            </span>
          </button>
        )}

        <div className="my-1 border-t border-zinc-200 dark:border-white/[0.07]" />

        {/* AI & Page Tools */}
        <button
          type="button"
          onClick={() => openAiWithPrompt('')}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
        >
          <Sparkles className="w-4 h-4" style={{ color: 'var(--ifie-accent)' }} />
          <span>Ask IFIE AI</span>
        </button>

        {!isInternal && (
          <>
            <button
              type="button"
              onClick={() =>
                openAiWithPrompt('Summarize the current page clearly with key bullet points.')
              }
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
            >
              <FileText className="w-4 h-4" />
              <span>Summarize page</span>
            </button>

            <button
              type="button"
              onClick={() =>
                openAiWithPrompt('Translate the key content of this page into Indonesian and English.')
              }
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
            >
              <Languages className="w-4 h-4" />
              <span>Translate page</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            close();
            setUiOverlay('findInPageOpen', true);
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
        >
          <Search className="w-4 h-4" />
          <span>Find in page</span>
        </button>

        {!isInternal && (
          <button
            type="button"
            onClick={() => {
              close();
              void saveCurrentPageOffline();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            <Download className="w-4 h-4" />
            <span>Save page offline</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            close();
            window.print();
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save as PDF</span>
        </button>

        <button
          type="button"
          onClick={handleFullscreen}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
        >
          <Maximize2 className="w-4 h-4" />
          <span>Fullscreen</span>
        </button>

        <button
          type="button"
          onClick={close}
          className="md:hidden w-full flex items-center justify-center gap-2 py-2.5 mt-1 rounded-xl bg-zinc-100 dark:bg-white/[0.06] text-xs font-medium text-zinc-600 dark:text-zinc-300"
        >
          <X className="w-3.5 h-3.5" />
          <span>Close</span>
        </button>
      </div>
    </div>
  );
}
