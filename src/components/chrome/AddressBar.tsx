import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Copy,
  FileCode2,
  Home,
  Lock,
  MoreVertical,
  Puzzle,
  RotateCw,
  Search,
  Share2,
  Shield,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { type FormEvent, type RefObject, useEffect, useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { useUserscriptStore } from '../../stores/useUserscriptStore';
import { getDisplayHost, isInternalUrl } from '../../utils/url';
import { IfieLogo } from '../icons/IfieLogo';

interface AddressBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
}

export function AddressBar({ inputRef }: AddressBarProps) {
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const bookmarks = useBrowserStore((s) => s.bookmarks);
  const settings = useBrowserStore((s) => s.settings);
  const aiDrawerOpen = useBrowserStore((s) => s.aiDrawerOpen);
  const automationDrawerOpen = useBrowserStore((s) => s.automationDrawerOpen);
  const userscriptPopupOpen = useUserscriptStore((s) => s.popupOpen);
  const setUserscriptPopupOpen = useUserscriptStore((s) => s.setPopupOpen);
  const userscriptsEnabled = useUserscriptStore((s) => s.settings.globalEnabled);

  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const goBack = useBrowserStore((s) => s.goBack);
  const goForward = useBrowserStore((s) => s.goForward);
  const reloadTab = useBrowserStore((s) => s.reloadTab);
  const stopTab = useBrowserStore((s) => s.stopTab);
  const goHome = useBrowserStore((s) => s.goHome);
  const toggleCurrentPageBookmark = useBrowserStore((s) => s.toggleCurrentPageBookmark);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const showToast = useBrowserStore((s) => s.showToast);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [draft, setDraft] = useState(activeTab.url === 'ifie://home' ? '' : activeTab.url);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(activeTab.url === 'ifie://home' ? '' : activeTab.url);
    }
  }, [activeTab.url, activeTab.id, focused]);

  const canGoBack = activeTab.historyIndex > 0;
  const canGoForward = activeTab.historyIndex < activeTab.historyStack.length - 1;
  const isHome = activeTab.url === 'ifie://home';
  const isInternal = isInternalUrl(activeTab.url);
  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) {
      void goHome();
      return;
    }
    inputRef.current?.blur();
    void navigateTo(draft);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(activeTab.url);
      showToast('URL copied to clipboard');
    } catch {
      showToast('Unable to copy URL');
    }
  };

  const handleShareUrl = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: activeTab.title, url: activeTab.url });
        return;
      } catch {
        // User canceled share
      }
    }
    await handleCopyUrl();
  };

  return (
    <header className="no-print relative z-30 flex items-center gap-2 px-2.5 md:px-3 pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-2 md:py-2 bg-white dark:bg-[#16161B] border-b border-zinc-200 dark:border-white/[0.07]">
      {/* Desktop Navigation Cluster */}
      <div className="hidden md:flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('ifie://home')}
          title="IFIE Home"
          className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <IfieLogo size={22} />
        </button>

        <button
          type="button"
          onClick={() => void goBack()}
          disabled={!canGoBack}
          title="Back"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-300 disabled:opacity-30 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void goForward()}
          disabled={!canGoForward}
          title="Forward"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-300 disabled:opacity-30 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => (activeTab.isLoading ? stopTab() : void reloadTab())}
          title={activeTab.isLoading ? 'Stop loading' : 'Reload (Ctrl+R)'}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
        >
          {activeTab.isLoading ? <X className="w-4 h-4" /> : <RotateCw className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => void goHome()}
          title="Home"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <Home className="w-4 h-4" />
        </button>
      </div>

      {/* Omnibox / URL Bar */}
      <form
        onSubmit={handleSubmit}
        className={`flex items-center gap-2 flex-1 min-w-0 h-12 md:h-9 px-3 rounded-xl border transition-colors ${
          focused
            ? 'bg-white dark:bg-[#22222A] border-[var(--ifie-accent)] ring-2 ring-[var(--ifie-accent)]/20'
            : 'bg-zinc-100 dark:bg-[#202027] border-zinc-200/80 dark:border-white/[0.07] hover:border-zinc-300 dark:hover:border-white/[0.15]'
        }`}
      >
        <span
          title={
            activeTab.isPrivate
              ? 'Private Session'
              : activeTab.isHttps
                ? 'Secure HTTPS / Internal'
                : 'Insecure HTTP'
          }
          className="shrink-0 flex items-center"
        >
          {activeTab.isPrivate ? (
            <Shield className="w-4 h-4 text-violet-500" />
          ) : isHome ? (
            <Search className="w-4 h-4 text-zinc-400" />
          ) : activeTab.isHttps ? (
            <Lock className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
          )}
        </span>

        {/* Mobile tap opens dedicated SearchOverlay (matching Reference Frames 007 & 095) */}
        <button
          type="button"
          onClick={() => setUiOverlay('searchOverlayOpen', true)}
          className="md:hidden flex-1 text-left text-sm truncate text-zinc-800 dark:text-zinc-100 min-w-0"
        >
          {isHome ? (
            <span className="text-zinc-400">Cari atau masukkan alamat web...</span>
          ) : (
            <span>{getDisplayHost(activeTab.url)}</span>
          )}
        </button>

        {/* Desktop inline editable omnibox */}
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onFocus={(e) => {
            setFocused(true);
            e.currentTarget.select();
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Search with ${settings.searchEngine} or enter URL...`}
          className="hidden md:block flex-1 min-w-0 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          aria-label="Address bar"
        />

        {focused && draft && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setDraft('');
            }}
            className="hidden md:flex w-6 h-6 items-center justify-center rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            aria-label="Clear address input"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {!isInternal && (
          <div className="hidden sm:flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleCurrentPageBookmark}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
              className="w-7 h-7 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08] transition-colors"
            >
              <Star
                className="w-3.5 h-3.5"
                fill={isBookmarked ? 'var(--ifie-accent)' : 'none'}
                style={isBookmarked ? { color: 'var(--ifie-accent)' } : undefined}
              />
            </button>

            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              title="Copy URL"
              className="hidden md:flex w-7 h-7 rounded-md items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08] transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void handleShareUrl()}
              title="Share URL"
              className="hidden lg:flex w-7 h-7 rounded-md items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08] transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </form>

      {/* Right Action Cluster */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Mobile Reload/Stop */}
        <button
          type="button"
          onClick={() => (activeTab.isLoading ? stopTab() : void reloadTab())}
          title={activeTab.isLoading ? 'Stop' : 'Reload'}
          className="md:hidden w-12 h-12 rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] shrink-0"
        >
          {activeTab.isLoading ? <X className="w-4 h-4" /> : <RotateCw className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => void navigateTo('ifie://vpn')}
          title={settings.vpnGuardEnabled ? 'IFIE VPN Active' : 'IFIE VPN Settings'}
          className={`hidden md:flex w-9 h-9 rounded-lg items-center justify-center transition-colors shrink-0 ${
            settings.vpnGuardEnabled
              ? 'bg-emerald-500/15 text-emerald-500'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
          }`}
        >
          <Shield className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setUiOverlay('automationDrawerOpen', !automationDrawerOpen)}
          title="Browser Automation"
          className={`hidden md:flex w-9 h-9 rounded-lg items-center justify-center transition-colors shrink-0 ${
            automationDrawerOpen
              ? 'bg-zinc-200 dark:bg-white/15 text-zinc-950 dark:text-white'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
          }`}
        >
          <Bot className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void navigateTo('ifie://extensions')}
          title="Extensions Manager"
          className="hidden md:flex w-9 h-9 rounded-lg items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <Puzzle className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setUserscriptPopupOpen(!userscriptPopupOpen)}
          title="IFIE Userscripts"
          aria-label="Open IFIE Userscripts menu"
          className={`flex w-9 h-9 rounded-lg items-center justify-center transition-colors shrink-0 ${
            userscriptPopupOpen
              ? 'bg-[#7C5CFF] text-white'
              : userscriptsEnabled
                ? 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
          }`}
        >
          <FileCode2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setUiOverlay('aiDrawerOpen', !aiDrawerOpen)}
          title="Toggle AI Sidebar"
          className={`hidden md:flex w-9 h-9 rounded-lg items-center justify-center transition-colors shrink-0 ${
            aiDrawerOpen
              ? 'text-white'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
          }`}
          style={aiDrawerOpen ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
        >
          <Sparkles className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setUiOverlay('pageMenuOpen', true)}
          title="Page Tools & Menu"
          className="w-12 h-12 md:w-9 md:h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
          aria-label="Open page menu"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>

      {/* Loading Progress Hairline */}
      {activeTab.isLoading && (
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-transparent overflow-hidden">
          <div
            className="h-full w-2/3 animate-pulse rounded-full"
            style={{ backgroundColor: 'var(--ifie-accent)' }}
          />
        </div>
      )}
    </header>
  );
}
