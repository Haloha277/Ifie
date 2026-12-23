import { create } from 'zustand';
import { getBrowserEngine } from '../engines/EngineFactory';
import { getAndroidWebViewPlugin } from '../engines/AndroidWebViewAdapter';
import { DEFAULT_EXTENSIONS } from '../services/extensionRuntime';
import type {
  AiChatEntry,
  AutomationLogEntry,
  AutomationPermissions,
  BookmarkItem,
  BrowserExtension,
  BrowserSettings,
  BrowserTab,
  ClosedTabRecord,
  DownloadCategory,
  DownloadItem,
  ExtractedPageData,
  HistoryEntry,
  OfflinePageItem,
  TabRenderMode,
} from '../types/browser';
import { readLocalJson, writeLocalJson } from '../utils/storage';
import { getDisplayHost, getInternalTitle, isInternalUrl, normalizeInputToUrl } from '../utils/url';

const STORAGE_KEYS = {
  bookmarks: 'ifie.bookmarks.v2',
  history: 'ifie.history.v1',
  settings: 'ifie.settings.v1',
  offline: 'ifie.offline.v1',
  extensions: 'ifie.extensions.v1',
  downloads: 'ifie.downloads.v1',
};

export const DEFAULT_SETTINGS: BrowserSettings = {
  searchEngine: 'google',
  homepage: 'ifie://home',
  theme: 'dark',
  accentColor: '#FF5A36',
  wallpaper: 'celestial',
  fontScale: 100,
  nightMode: true,
  darkWebPages: false,
  showTabBar: true,
  addressBarPosition: 'top',
  scrollBehavior: 'never_hide',
  javaScriptEnabled: true,
  desktopSiteDefault: false,
  httpsFirst: true,
  adBlockerEnabled: true,
  trackerBlockerEnabled: true,
  dataSaverEnabled: false,
  vpnGuardEnabled: false,
  popupBlockerEnabled: true,
  safeBrowsingEnabled: true,
  cookiePolicy: 'block_third_party',
  secureDns: 'cloudflare',
  askBeforeDownload: false,
  downloadFolder: '~/Downloads/IFIE',
  tabSuspensionEnabled: true,
  defaultZoom: 100,
  forceZoom: false,
  clearOnExit: false,
  toolbarShortcuts: ['back', 'forward', 'home', 'tabs', 'menu'],
};

const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: 'bm-fb',
    title: 'Facebook',
    url: 'https://www.facebook.com',
    folder: 'Speed Dial',
    isFavorite: true,
    createdAt: Date.now() - 86400000 * 4,
  },
  {
    id: 'bm-google',
    title: 'Google',
    url: 'https://www.google.com',
    folder: 'Speed Dial',
    isFavorite: true,
    createdAt: Date.now() - 86400000 * 4,
  },
  {
    id: 'bm-ig',
    title: 'Instagram',
    url: 'https://www.instagram.com',
    folder: 'Speed Dial',
    isFavorite: true,
    createdAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'bm-yt',
    title: 'YouTube',
    url: 'https://www.youtube.com',
    folder: 'Speed Dial',
    isFavorite: true,
    createdAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'bm-github',
    title: 'GitHub',
    url: 'https://github.com',
    folder: 'Development',
    isFavorite: true,
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'bm-wiki',
    title: 'Wikipedia',
    url: 'https://en.wikipedia.org',
    folder: 'Speed Dial',
    isFavorite: true,
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'bm-mdn',
    title: 'MDN Docs',
    url: 'https://developer.mozilla.org',
    folder: 'Development',
    isFavorite: true,
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'bm-archive',
    title: 'Archive',
    url: 'https://archive.org',
    folder: 'Speed Dial',
    isFavorite: true,
    createdAt: Date.now() - 3600000 * 12,
  },
  {
    id: 'bm-hn',
    title: 'Hacker News',
    url: 'https://news.ycombinator.com',
    folder: 'Tech',
    isFavorite: true,
    createdAt: Date.now() - 3600000 * 6,
  },
];

function createTabObject(params: {
  url?: string;
  isPrivate?: boolean;
  desktopMode?: boolean;
  zoomLevel?: number;
  darkWebOverride?: boolean;
}): BrowserTab {
  const targetUrl = params.url || 'ifie://home';
  const internal = isInternalUrl(targetUrl);
  return {
    id: crypto.randomUUID(),
    title: internal ? getInternalTitle(targetUrl) : getDisplayHost(targetUrl),
    url: targetUrl,
    isPrivate: Boolean(params.isPrivate),
    isPinned: false,
    isSuspended: false,
    isLoading: !internal,
    loadProgress: internal ? 100 : 18,
    isHttps: internal || targetUrl.startsWith('https://'),
    historyStack: [targetUrl],
    historyIndex: 0,
    zoomLevel: params.zoomLevel ?? 100,
    desktopMode: Boolean(params.desktopMode),
    darkWebOverride: Boolean(params.darkWebOverride),
    renderMode: internal ? 'internal' : 'reader',
    frameAllowed: internal,
    lastActiveAt: Date.now(),
  };
}

function classifyDownloadCategory(filename: string, mime: string): DownloadCategory {
  const lower = `${filename} ${mime}`.toLowerCase();
  if (/image\/|\.(png|jpe?g|webp|gif|svg|avif)\b/.test(lower)) return 'image';
  if (/video\/|\.(mp4|webm|mkv|mov)\b/.test(lower)) return 'video';
  if (/audio\/|\.(mp3|wav|ogg|flac|m4a)\b/.test(lower)) return 'audio';
  if (/pdf|text\/|json|markdown|\.(pdf|txt|md|csv|docx?|json)\b/.test(lower)) return 'document';
  return 'other';
}

export interface ToastNotice {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface BrowserStoreState {
  tabs: BrowserTab[];
  activeTabId: string;
  closedTabs: ClosedTabRecord[];
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  downloads: DownloadItem[];
  offlinePages: OfflinePageItem[];
  settings: BrowserSettings;
  extensions: BrowserExtension[];

  // AI & Automation runtime state
  aiMessages: AiChatEntry[];
  privateAiMessages: AiChatEntry[];
  aiPendingQuote: string;
  automationPermissions: AutomationPermissions;
  automationLogs: AutomationLogEntry[];
  automationRunning: boolean;

  // Active UI surfaces
  tabManagerOpen: boolean;
  tabManagerFilter: 'normal' | 'private';
  quickMenuOpen: boolean;
  pageMenuOpen: boolean;
  searchOverlayOpen: boolean;
  aiDrawerOpen: boolean;
  aiSettingsOpen: boolean;
  automationDrawerOpen: boolean;
  findInPageOpen: boolean;
  findQuery: string;
  clearDataModalOpen: boolean;
  editingBookmark: BookmarkItem | null;
  toast: ToastNotice | null;

  // Actions: Tabs & Navigation
  createTab: (options?: { url?: string; isPrivate?: boolean; background?: boolean }) => string;
  closeTab: (tabId: string) => void;
  closeAllTabs: (isPrivate?: boolean) => void;
  switchTab: (tabId: string) => void;
  duplicateTab: (tabId: string) => void;
  togglePinTab: (tabId: string) => void;
  restoreClosedTab: () => void;
  navigateTo: (rawInput: string, options?: { tabId?: string; preferReader?: boolean }) => Promise<void>;
  goBack: (tabId?: string) => Promise<void>;
  goForward: (tabId?: string) => Promise<void>;
  reloadTab: (tabId?: string) => Promise<void>;
  stopTab: (tabId?: string) => void;
  goHome: (tabId?: string) => Promise<void>;
  switchTabRenderMode: (tabId: string, mode: TabRenderMode) => Promise<void>;
  setTabZoom: (tabId: string, zoomLevel: number) => void;
  toggleTabDesktopMode: (tabId: string) => Promise<void>;

  // Actions: Bookmarks
  addBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => void;
  updateBookmark: (id: string, patch: Partial<BookmarkItem>) => void;
  removeBookmark: (id: string) => void;
  toggleCurrentPageBookmark: () => void;
  setEditingBookmark: (bm: BookmarkItem | null) => void;

  // Actions: History
  recordHistory: (entry: { title: string; url: string; type: 'web' | 'ai'; favicon?: string }) => void;
  deleteHistoryEntry: (id: string) => void;
  clearHistory: (type?: 'web' | 'ai' | 'all') => void;

  // Actions: Downloads & Offline
  startDownload: (url: string, filename?: string) => Promise<void>;
  saveGeneratedFileDownload: (filename: string, content: string, mimeType: string) => void;
  removeDownload: (id: string) => void;
  saveCurrentPageOffline: () => Promise<void>;
  openOfflinePage: (item: OfflinePageItem) => void;
  removeOfflinePage: (id: string) => void;

  // Actions: Settings & Privacy
  updateSettings: (patch: Partial<BrowserSettings>) => void;
  resetSettings: () => void;
  clearBrowsingData: (options: {
    history: boolean;
    tabs: boolean;
    aiActivity: boolean;
    cookiesAndCache: boolean;
    downloads: boolean;
    offlinePages: boolean;
  }) => Promise<void>;

  // Actions: Extensions
  toggleExtension: (id: string) => void;
  updateExtensionSetting: (id: string, key: string, value: boolean | string | number) => void;

  // Actions: AI & Automation
  addAiMessage: (entry: Omit<AiChatEntry, 'id' | 'createdAt'>, isPrivate: boolean) => void;
  clearAiChat: (isPrivate: boolean) => void;
  openAiWithPrompt: (promptText: string) => void;
  setAiPendingQuote: (text: string) => void;
  updateAutomationPermissions: (patch: Partial<AutomationPermissions>) => void;
  appendAutomationLog: (log: Omit<AutomationLogEntry, 'id' | 'timestamp'>) => void;
  clearAutomationLogs: () => void;
  setAutomationRunning: (running: boolean) => void;

  // Actions: UI Toggles
  setUiOverlay: (
    key:
      | 'tabManagerOpen'
      | 'quickMenuOpen'
      | 'pageMenuOpen'
      | 'searchOverlayOpen'
      | 'aiDrawerOpen'
      | 'aiSettingsOpen'
      | 'automationDrawerOpen'
      | 'findInPageOpen'
      | 'clearDataModalOpen',
    open: boolean,
  ) => void;
  setTabManagerFilter: (filter: 'normal' | 'private') => void;
  setFindQuery: (query: string) => void;
  showToast: (message: string, actionLabel?: string, onAction?: () => void) => void;
  dismissToast: () => void;
}

const initialSettings = {
  ...DEFAULT_SETTINGS,
  ...readLocalJson<Partial<BrowserSettings>>(STORAGE_KEYS.settings, {}),
};

const initialTab = createTabObject({
  url: initialSettings.homepage || 'ifie://home',
  desktopMode: initialSettings.desktopSiteDefault,
  zoomLevel: initialSettings.defaultZoom,
  darkWebOverride: initialSettings.darkWebPages,
});

export const useBrowserStore = create<BrowserStoreState>((set, get) => {
  const engine = getBrowserEngine();

  const applyTabSuspension = (tabs: BrowserTab[], activeId: string, enabled: boolean): BrowserTab[] => {
    if (!enabled || tabs.length <= 4) {
      return tabs.map((t) => (t.id === activeId && t.isSuspended ? { ...t, isSuspended: false } : t));
    }
    const sortedOthers = tabs
      .filter((t) => t.id !== activeId && !t.isPinned && !isInternalUrl(t.url))
      .sort((a, b) => a.lastActiveAt - b.lastActiveAt);

    const suspendIds = new Set(sortedOthers.slice(0, Math.max(0, sortedOthers.length - 3)).map((t) => t.id));
    return tabs.map((t) => {
      if (t.id === activeId) {
        return { ...t, isSuspended: false, lastActiveAt: Date.now() };
      }
      if (suspendIds.has(t.id) && !t.isSuspended) {
        void engine.suspendTabSession(t.id);
        return { ...t, isSuspended: true };
      }
      return t;
    });
  };

  const executeEngineNavigation = async (
    tabId: string,
    targetUrl: string,
    options: { pushHistory: boolean; preferReader?: boolean },
  ) => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === tabId);
    if (!tab) return;

    const internal = isInternalUrl(targetUrl);

    set((s) => ({
      tabs: s.tabs.map((t) => {
        if (t.id !== tabId) return t;
        let nextStack = t.historyStack;
        let nextIndex = t.historyIndex;
        if (options.pushHistory && t.historyStack[t.historyIndex] !== targetUrl) {
          nextStack = [...t.historyStack.slice(0, t.historyIndex + 1), targetUrl];
          nextIndex = nextStack.length - 1;
        }
        return {
          ...t,
          url: targetUrl,
          title: internal ? getInternalTitle(targetUrl) : getDisplayHost(targetUrl),
          isLoading: !internal,
          loadProgress: internal ? 100 : 25,
          isSuspended: false,
          error: undefined,
          historyStack: nextStack,
          historyIndex: nextIndex,
          renderMode: internal ? 'internal' : t.renderMode,
          lastActiveAt: Date.now(),
        };
      }),
    }));

    const result = await engine.navigate({
      tabId,
      url: targetUrl,
      desktopMode: tab.desktopMode,
      isPrivate: tab.isPrivate,
      javaScriptEnabled: state.settings.javaScriptEnabled,
      preferReader: options.preferReader,
    });

    set((s) => ({
      tabs: s.tabs.map((t) => {
        if (t.id !== tabId) return t;
        return {
          ...t,
          url: result.finalUrl,
          title: result.title,
          favicon: result.favicon,
          isHttps: result.isHttps,
          isLoading: false,
          loadProgress: 100,
          renderMode: result.renderMode,
          frameAllowed: result.frameAllowed,
          frameBlockReason: result.frameBlockReason,
          readerData: result.readerData,
          error: result.error,
          previewSummary: result.readerData?.description || result.title,
        };
      }),
    }));

    // Strictly isolate private tabs from persistent browsing history
    if (!tab.isPrivate && !internal && !result.error) {
      get().recordHistory({
        title: result.title || getDisplayHost(result.finalUrl),
        url: result.finalUrl,
        type: 'web',
        favicon: result.favicon,
      });
    }
  };

  return {
    tabs: [initialTab],
    activeTabId: initialTab.id,
    closedTabs: [],
    bookmarks: readLocalJson<BookmarkItem[]>(STORAGE_KEYS.bookmarks, DEFAULT_BOOKMARKS),
    history: readLocalJson<HistoryEntry[]>(STORAGE_KEYS.history, []),
    downloads: readLocalJson<DownloadItem[]>(STORAGE_KEYS.downloads, []),
    offlinePages: readLocalJson<OfflinePageItem[]>(STORAGE_KEYS.offline, []),
    settings: initialSettings,
    extensions: readLocalJson<BrowserExtension[]>(STORAGE_KEYS.extensions, DEFAULT_EXTENSIONS),

    aiMessages: [],
    privateAiMessages: [],
    aiPendingQuote: '',
    automationPermissions: {
      allowRead: true,
      allowInteract: true,
      allowNavigate: true,
      allowSnapshot: true,
    },
    automationLogs: [],
    automationRunning: false,

    tabManagerOpen: false,
    tabManagerFilter: 'normal',
    quickMenuOpen: false,
    pageMenuOpen: false,
    searchOverlayOpen: false,
    aiDrawerOpen: false,
    aiSettingsOpen: false,
    automationDrawerOpen: false,
    findInPageOpen: false,
    findQuery: '',
    clearDataModalOpen: false,
    editingBookmark: null,
    toast: null,

    createTab: (options) => {
      const s = get();
      const targetUrl = options?.url || s.settings.homepage || 'ifie://home';
      const newTab = createTabObject({
        url: targetUrl,
        isPrivate: options?.isPrivate,
        desktopMode: s.settings.desktopSiteDefault,
        zoomLevel: s.settings.defaultZoom,
        darkWebOverride: s.settings.darkWebPages,
      });

      void engine.createTabSession(newTab.id, newTab.isPrivate);

      const nextTabs = [...s.tabs, newTab];
      const nextActiveId = options?.background ? s.activeTabId : newTab.id;

      set({
        tabs: applyTabSuspension(nextTabs, nextActiveId, s.settings.tabSuspensionEnabled),
        activeTabId: nextActiveId,
        tabManagerFilter: newTab.isPrivate ? 'private' : s.tabManagerFilter,
      });

      if (!isInternalUrl(targetUrl)) {
        void executeEngineNavigation(newTab.id, targetUrl, { pushHistory: false });
      }

      return newTab.id;
    },

    closeTab: (tabId) => {
      const s = get();
      const target = s.tabs.find((t) => t.id === tabId);
      if (!target) return;

      void engine.destroyTabSession(tabId);

      const remaining = s.tabs.filter((t) => t.id !== tabId);
      const closedRecord: ClosedTabRecord[] = target.isPrivate
        ? s.closedTabs
        : [{ title: target.title, url: target.url, favicon: target.favicon, closedAt: Date.now() }, ...s.closedTabs].slice(0, 15);

      if (remaining.length === 0) {
        const fresh = createTabObject({
          url: s.settings.homepage || 'ifie://home',
          isPrivate: target.isPrivate,
          desktopMode: s.settings.desktopSiteDefault,
          zoomLevel: s.settings.defaultZoom,
        });
        set({
          tabs: [fresh],
          activeTabId: fresh.id,
          closedTabs: closedRecord,
        });
        return;
      }

      let nextActiveId = s.activeTabId;
      if (s.activeTabId === tabId) {
        const closedIdx = s.tabs.findIndex((t) => t.id === tabId);
        const fallbackTab = remaining[Math.min(closedIdx, remaining.length - 1)];
        nextActiveId = fallbackTab.id;
      }

      set({
        tabs: applyTabSuspension(remaining, nextActiveId, s.settings.tabSuspensionEnabled),
        activeTabId: nextActiveId,
        closedTabs: closedRecord,
      });
    },

    closeAllTabs: (isPrivate) => {
      const s = get();
      const toClose = isPrivate === undefined ? s.tabs : s.tabs.filter((t) => t.isPrivate === isPrivate);
      for (const t of toClose) {
        void engine.destroyTabSession(t.id);
      }
      const kept = isPrivate === undefined ? [] : s.tabs.filter((t) => t.isPrivate !== isPrivate);
      if (kept.length === 0) {
        const fresh = createTabObject({
          url: s.settings.homepage || 'ifie://home',
          isPrivate: false,
          desktopMode: s.settings.desktopSiteDefault,
          zoomLevel: s.settings.defaultZoom,
        });
        set({ tabs: [fresh], activeTabId: fresh.id, tabManagerOpen: false });
        return;
      }
      set({ tabs: kept, activeTabId: kept[0].id });
    },

    switchTab: (tabId) => {
      const s = get();
      const target = s.tabs.find((t) => t.id === tabId);
      if (!target) return;

      if (target.isSuspended) {
        void engine.resumeTabSession(tabId);
      }

      set({
        tabs: applyTabSuspension(s.tabs, tabId, s.settings.tabSuspensionEnabled),
        activeTabId: tabId,
        tabManagerOpen: false,
      });
    },

    duplicateTab: (tabId) => {
      const s = get();
      const src = s.tabs.find((t) => t.id === tabId);
      if (!src) return;
      get().createTab({ url: src.url, isPrivate: src.isPrivate });
    },

    togglePinTab: (tabId) => {
      set((s) => ({
        tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, isPinned: !t.isPinned } : t)),
      }));
    },

    restoreClosedTab: () => {
      const s = get();
      if (s.closedTabs.length === 0) {
        get().showToast('No recently closed tabs to restore');
        return;
      }
      const [latest, ...rest] = s.closedTabs;
      set({ closedTabs: rest });
      get().createTab({ url: latest.url, isPrivate: false });
    },

    navigateTo: async (rawInput, options) => {
      const s = get();
      const tabId = options?.tabId || s.activeTabId;
      const normalized = normalizeInputToUrl(
        rawInput,
        s.settings.searchEngine,
        s.settings.httpsFirst,
      );
      set({ searchOverlayOpen: false, pageMenuOpen: false, quickMenuOpen: false });
      await executeEngineNavigation(tabId, normalized.url, {
        pushHistory: true,
        preferReader: options?.preferReader,
      });
    },

    goBack: async (tabId) => {
      const s = get();
      const id = tabId || s.activeTabId;
      const tab = s.tabs.find((t) => t.id === id);
      if (!tab || tab.historyIndex <= 0) return;

      const prevIndex = tab.historyIndex - 1;
      const prevUrl = tab.historyStack[prevIndex];
      set((st) => ({
        tabs: st.tabs.map((t) => (t.id === id ? { ...t, historyIndex: prevIndex } : t)),
      }));
      await executeEngineNavigation(id, prevUrl, { pushHistory: false });
    },

    goForward: async (tabId) => {
      const s = get();
      const id = tabId || s.activeTabId;
      const tab = s.tabs.find((t) => t.id === id);
      if (!tab || tab.historyIndex >= tab.historyStack.length - 1) return;

      const nextIndex = tab.historyIndex + 1;
      const nextUrl = tab.historyStack[nextIndex];
      set((st) => ({
        tabs: st.tabs.map((t) => (t.id === id ? { ...t, historyIndex: nextIndex } : t)),
      }));
      await executeEngineNavigation(id, nextUrl, { pushHistory: false });
    },

    reloadTab: async (tabId) => {
      const s = get();
      const id = tabId || s.activeTabId;
      const tab = s.tabs.find((t) => t.id === id);
      if (!tab) return;
      await executeEngineNavigation(id, tab.url, {
        pushHistory: false,
        preferReader: tab.renderMode === 'reader',
      });
    },

    stopTab: (tabId) => {
      const id = tabId || get().activeTabId;
      engine.stopLoading(id);
      set((s) => ({
        tabs: s.tabs.map((t) => (t.id === id ? { ...t, isLoading: false, loadProgress: 100 } : t)),
      }));
    },

    goHome: async (tabId) => {
      const s = get();
      const id = tabId || s.activeTabId;
      await get().navigateTo(s.settings.homepage || 'ifie://home', { tabId: id });
    },

    switchTabRenderMode: async (tabId, mode) => {
      const s = get();
      const tab = s.tabs.find((t) => t.id === tabId);
      if (!tab) return;

      if (mode === 'reader' && !tab.readerData && !isInternalUrl(tab.url)) {
        set((st) => ({
          tabs: st.tabs.map((t) => (t.id === tabId ? { ...t, isLoading: true } : t)),
        }));
        try {
          const data = await engine.extractReaderContent(tab.url, tab.desktopMode);
          set((st) => ({
            tabs: st.tabs.map((t) =>
              t.id === tabId
                ? {
                    ...t,
                    renderMode: 'reader',
                    readerData: data,
                    title: data.title || t.title,
                    isLoading: false,
                  }
                : t,
            ),
          }));
        } catch (err) {
          set((st) => ({
            tabs: st.tabs.map((t) => (t.id === tabId ? { ...t, isLoading: false } : t)),
          }));
          get().showToast(err instanceof Error ? err.message : 'Unable to switch to Reader view');
        }
        return;
      }

      if (mode === 'iframe' && !tab.frameAllowed) {
        get().showToast(
          tab.frameBlockReason ||
            'Target website blocks embedded framing via X-Frame-Options/CSP. Use Reader View or Open Externally.',
        );
        return;
      }

      set((st) => ({
        tabs: st.tabs.map((t) => (t.id === tabId ? { ...t, renderMode: mode } : t)),
      }));
    },

    setTabZoom: (tabId, zoomLevel) => {
      const clamped = Math.min(200, Math.max(50, zoomLevel));
      void engine.setZoom(tabId, clamped);
      set((s) => ({
        tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, zoomLevel: clamped } : t)),
      }));
    },

    toggleTabDesktopMode: async (tabId) => {
      const s = get();
      const tab = s.tabs.find((t) => t.id === tabId);
      if (!tab) return;
      const nextDesktop = !tab.desktopMode;
      set((st) => ({
        tabs: st.tabs.map((t) => (t.id === tabId ? { ...t, desktopMode: nextDesktop } : t)),
      }));
      if (!isInternalUrl(tab.url)) {
        await executeEngineNavigation(tabId, tab.url, {
          pushHistory: false,
          preferReader: tab.renderMode === 'reader',
        });
      }
    },

    addBookmark: (item) => {
      const next: BookmarkItem = {
        ...item,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
      };
      set((s) => {
        const updated = [next, ...s.bookmarks];
        writeLocalJson(STORAGE_KEYS.bookmarks, updated);
        return { bookmarks: updated };
      });
      get().showToast('Bookmark saved');
    },

    updateBookmark: (id, patch) => {
      set((s) => {
        const updated = s.bookmarks.map((b) => (b.id === id ? { ...b, ...patch } : b));
        writeLocalJson(STORAGE_KEYS.bookmarks, updated);
        return { bookmarks: updated, editingBookmark: null };
      });
      get().showToast('Bookmark updated');
    },

    removeBookmark: (id) => {
      set((s) => {
        const updated = s.bookmarks.filter((b) => b.id !== id);
        writeLocalJson(STORAGE_KEYS.bookmarks, updated);
        return { bookmarks: updated };
      });
      get().showToast('Bookmark removed');
    },

    toggleCurrentPageBookmark: () => {
      const s = get();
      const tab = s.tabs.find((t) => t.id === s.activeTabId);
      if (!tab || isInternalUrl(tab.url)) return;
      const existing = s.bookmarks.find((b) => b.url === tab.url);
      if (existing) {
        get().removeBookmark(existing.id);
      } else {
        get().addBookmark({
          title: tab.title || getDisplayHost(tab.url),
          url: tab.url,
          folder: 'Bookmarks',
          isFavorite: false,
          favicon: tab.favicon,
        });
      }
    },

    setEditingBookmark: (bm) => set({ editingBookmark: bm }),

    recordHistory: ({ title, url, type, favicon }) => {
      set((s) => {
        const now = Date.now();
        const existingIdx = s.history.findIndex((h) => h.url === url && h.type === type);
        let updated: HistoryEntry[];
        if (existingIdx >= 0 && now - s.history[existingIdx].visitedAt < 1000 * 60 * 30) {
          updated = s.history.map((h, i) =>
            i === existingIdx ? { ...h, title, visitedAt: now, visitCount: h.visitCount + 1 } : h,
          );
        } else {
          const entry: HistoryEntry = {
            id: crypto.randomUUID(),
            title,
            url,
            visitedAt: now,
            visitCount: 1,
            type,
            favicon,
          };
          updated = [entry, ...s.history].slice(0, 500);
        }
        writeLocalJson(STORAGE_KEYS.history, updated);
        return { history: updated };
      });
    },

    deleteHistoryEntry: (id) => {
      set((s) => {
        const updated = s.history.filter((h) => h.id !== id);
        writeLocalJson(STORAGE_KEYS.history, updated);
        return { history: updated };
      });
    },

    clearHistory: (type = 'all') => {
      set((s) => {
        const updated = type === 'all' ? [] : s.history.filter((h) => h.type !== type);
        writeLocalJson(STORAGE_KEYS.history, updated);
        return { history: updated };
      });
      get().showToast('History cleared');
    },

    startDownload: async (rawUrl, suggestedName) => {
      const id = crypto.randomUUID();
      let cleanUrl = rawUrl.trim();
      if (!/^https?:\/\//i.test(cleanUrl)) {
        cleanUrl = `https://${cleanUrl}`;
      }

      let derivedName = suggestedName || 'ifie-download';
      try {
        const parsed = new URL(cleanUrl);
        derivedName = suggestedName || parsed.pathname.split('/').pop() || parsed.hostname;
      } catch {
        get().showToast('Invalid download URL');
        return;
      }

      const initialItem: DownloadItem = {
        id,
        filename: derivedName,
        url: cleanUrl,
        mimeType: 'application/octet-stream',
        category: classifyDownloadCategory(derivedName, ''),
        totalBytes: 0,
        receivedBytes: 0,
        progress: 0,
        status: 'downloading',
        createdAt: Date.now(),
        androidIntentAction: 'android.intent.action.VIEW',
      };

      set((s) => {
        const updated = [initialItem, ...s.downloads];
        writeLocalJson(STORAGE_KEYS.downloads, updated.map((d) => ({ ...d, blobUrl: undefined })));
        return { downloads: updated };
      });

      const nativeDownloadPlugin = getAndroidWebViewPlugin();
      if (nativeDownloadPlugin) {
        try {
          const { downloadId } = await nativeDownloadPlugin.downloadFile({
            tabId: get().activeTabId,
            url: cleanUrl,
            filename: derivedName,
          });
          set((s) => ({
            downloads: s.downloads.map((d) => d.id === id ? { ...d, nativeDownloadId: downloadId, status: 'queued' as const } : d),
          }));
          const pollNativeDownload = async (attempt = 0): Promise<void> => {
            try {
              const status = await nativeDownloadPlugin.getDownloadStatus({ downloadId });
              const progress = status.totalBytes > 0
                ? Math.min(100, Math.round((status.receivedBytes / status.totalBytes) * 100))
                : status.status === 'completed' ? 100 : 0;
              set((s) => ({
                downloads: s.downloads.map((d) => d.id === id ? {
                  ...d,
                  status: status.status,
                  totalBytes: Math.max(0, status.totalBytes),
                  receivedBytes: Math.max(0, status.receivedBytes),
                  progress,
                  localUri: status.localUri || d.localUri,
                  error: status.status === 'failed' ? `Android DownloadManager error ${status.reason}` : undefined,
                } : d),
              }));
              if ((status.status === 'queued' || status.status === 'downloading') && attempt < 1800) {
                setTimeout(() => { void pollNativeDownload(attempt + 1); }, 1000);
              }
            } catch (error) {
              if (attempt < 5) {
                setTimeout(() => { void pollNativeDownload(attempt + 1); }, 1500);
              } else {
                set((s) => ({
                  downloads: s.downloads.map((d) => d.id === id ? {
                    ...d,
                    status: 'failed' as const,
                    error: error instanceof Error ? error.message : 'Unable to query Android download',
                  } : d),
                }));
              }
            }
          };
          void pollNativeDownload();
          get().showToast(`Download started: ${derivedName}`);
        } catch (error) {
          set((s) => ({
            downloads: s.downloads.map((d) => d.id === id ? {
              ...d,
              status: 'failed' as const,
              error: error instanceof Error ? error.message : 'Unable to start Android download',
            } : d),
          }));
          get().showToast(`Download failed: ${error instanceof Error ? error.message : 'Android download error'}`);
        }
        return;
      }

      try {
        const proxyUrl = `/api/downloads/proxy?url=${encodeURIComponent(cleanUrl)}&filename=${encodeURIComponent(derivedName)}`;
        const response = await fetch(proxyUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const mimeType = response.headers.get('content-type') || 'application/octet-stream';
        const totalBytes = Number(response.headers.get('content-length') || '0');
        const reader = response.body?.getReader();

        const chunks: Uint8Array[] = [];
        let receivedBytes = 0;

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              receivedBytes += value.byteLength;
              const progress = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 50;
              set((s) => ({
                downloads: s.downloads.map((d) =>
                  d.id === id ? { ...d, receivedBytes, totalBytes: totalBytes || receivedBytes, progress, mimeType } : d,
                ),
              }));
            }
          }
        }

        const blob = new Blob(chunks as BlobPart[], { type: mimeType });
        const blobUrl = URL.createObjectURL(blob);

        set((s) => {
          const updated = s.downloads.map((d) =>
            d.id === id
              ? {
                  ...d,
                  mimeType,
                  category: classifyDownloadCategory(derivedName, mimeType),
                  totalBytes: totalBytes || receivedBytes,
                  receivedBytes,
                  progress: 100,
                  status: 'completed' as const,
                  blobUrl,
                }
              : d,
          );
          writeLocalJson(STORAGE_KEYS.downloads, updated.map((d) => ({ ...d, blobUrl: undefined })));
          return { downloads: updated };
        });

        // Trigger standard browser file save
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = derivedName;
        document.body.appendChild(a);
        a.click();
        a.remove();

        get().showToast(`Downloaded ${derivedName}`);
      } catch (err) {
        set((s) => {
          const updated = s.downloads.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: 'failed' as const,
                  error: err instanceof Error ? err.message : 'Download failed',
                }
              : d,
          );
          writeLocalJson(STORAGE_KEYS.downloads, updated.map((d) => ({ ...d, blobUrl: undefined })));
          return { downloads: updated };
        });
        get().showToast(`Download failed: ${err instanceof Error ? err.message : 'Network error'}`);
      }
    },

    saveGeneratedFileDownload: (filename, content, mimeType) => {
      const blob = new Blob([content], { type: mimeType });
      const blobUrl = URL.createObjectURL(blob);
      const item: DownloadItem = {
        id: crypto.randomUUID(),
        filename,
        url: 'ifie://generated-export',
        mimeType,
        category: classifyDownloadCategory(filename, mimeType),
        totalBytes: blob.size,
        receivedBytes: blob.size,
        progress: 100,
        status: 'completed',
        createdAt: Date.now(),
        blobUrl,
        androidIntentAction: 'android.intent.action.VIEW',
      };

      set((s) => {
        const updated = [item, ...s.downloads];
        writeLocalJson(STORAGE_KEYS.downloads, updated.map((d) => ({ ...d, blobUrl: undefined })));
        return { downloads: updated };
      });

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      get().showToast(`Saved ${filename}`);
    },

    removeDownload: (id) => {
      set((s) => {
        const target = s.downloads.find((d) => d.id === id);
        if (target?.blobUrl) URL.revokeObjectURL(target.blobUrl);
        const updated = s.downloads.filter((d) => d.id !== id);
        writeLocalJson(STORAGE_KEYS.downloads, updated.map((d) => ({ ...d, blobUrl: undefined })));
        return { downloads: updated };
      });
    },

    saveCurrentPageOffline: async () => {
      const s = get();
      const tab = s.tabs.find((t) => t.id === s.activeTabId);
      if (!tab || isInternalUrl(tab.url)) {
        get().showToast('Open a web page first to save offline');
        return;
      }

      try {
        const pageData =
          tab.readerData || (await engine.extractReaderContent(tab.url, tab.desktopMode));

        const offlineItem: OfflinePageItem = {
          id: crypto.randomUUID(),
          url: pageData.url,
          title: pageData.title || tab.title,
          description: pageData.description || '',
          savedAt: Date.now(),
          wordCount: pageData.wordCount,
          pageData,
        };

        set((st) => {
          const filtered = st.offlinePages.filter((p) => p.url !== offlineItem.url);
          const updated = [offlineItem, ...filtered].slice(0, 50);
          writeLocalJson(STORAGE_KEYS.offline, updated);
          return { offlinePages: updated };
        });

        get().showToast('Saved page for offline reading');
      } catch (err) {
        get().showToast(err instanceof Error ? err.message : 'Could not save offline copy');
      }
    },

    openOfflinePage: (item) => {
      const id = get().createTab({ url: item.url });
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === id
            ? {
                ...t,
                title: item.title,
                isLoading: false,
                loadProgress: 100,
                renderMode: 'offline',
                readerData: item.pageData,
              }
            : t,
        ),
      }));
    },

    removeOfflinePage: (id) => {
      set((s) => {
        const updated = s.offlinePages.filter((p) => p.id !== id);
        writeLocalJson(STORAGE_KEYS.offline, updated);
        return { offlinePages: updated };
      });
    },

    updateSettings: (patch) => {
      set((s) => {
        const next = { ...s.settings, ...patch };
        writeLocalJson(STORAGE_KEYS.settings, next);
        return { settings: next };
      });
    },

    resetSettings: () => {
      writeLocalJson(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
      set({ settings: DEFAULT_SETTINGS });
      get().showToast('Settings reset to defaults');
    },

    clearBrowsingData: async (options) => {
      await engine.clearSessionData({
        cookies: options.cookiesAndCache,
        cache: options.cookiesAndCache,
      });

      set((s) => {
        let nextHistory = s.history;
        if (options.history) {
          nextHistory = nextHistory.filter((h) => h.type !== 'web');
        }
        if (options.aiActivity) {
          nextHistory = nextHistory.filter((h) => h.type !== 'ai');
        }
        writeLocalJson(STORAGE_KEYS.history, nextHistory);

        const nextDownloads = options.downloads ? [] : s.downloads;
        if (options.downloads) {
          writeLocalJson(STORAGE_KEYS.downloads, []);
        }

        const nextOffline = options.offlinePages ? [] : s.offlinePages;
        if (options.offlinePages) {
          writeLocalJson(STORAGE_KEYS.offline, []);
        }

        return {
          history: nextHistory,
          downloads: nextDownloads,
          offlinePages: nextOffline,
          aiMessages: options.aiActivity ? [] : s.aiMessages,
          privateAiMessages: options.aiActivity ? [] : s.privateAiMessages,
          clearDataModalOpen: false,
        };
      });

      if (options.tabs) {
        get().closeAllTabs();
      }

      get().showToast('Selected browsing data cleared');
    },

    toggleExtension: (id) => {
      set((s) => {
        const updated = s.extensions.map((ext) =>
          ext.id === id ? { ...ext, enabled: !ext.enabled } : ext,
        );
        writeLocalJson(STORAGE_KEYS.extensions, updated);
        return { extensions: updated };
      });
    },

    updateExtensionSetting: (id, key, value) => {
      set((s) => {
        const updated = s.extensions.map((ext) =>
          ext.id === id
            ? { ...ext, settings: { ...ext.settings, [key]: value } }
            : ext,
        );
        writeLocalJson(STORAGE_KEYS.extensions, updated);
        return { extensions: updated };
      });
    },

    addAiMessage: (entry, isPrivate) => {
      const full: AiChatEntry = {
        ...entry,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
      };
      set((s) =>
        isPrivate
          ? { privateAiMessages: [...s.privateAiMessages, full] }
          : { aiMessages: [...s.aiMessages, full] },
      );
      if (!isPrivate && entry.role === 'user') {
        get().recordHistory({
          title: entry.content.slice(0, 72),
          url: `ifie://ai?q=${encodeURIComponent(entry.content.slice(0, 48))}`,
          type: 'ai',
        });
      }
    },

    clearAiChat: (isPrivate) => {
      set((s) =>
        isPrivate
          ? { privateAiMessages: [] }
          : { aiMessages: [], privateAiMessages: s.privateAiMessages },
      );
    },

    openAiWithPrompt: (promptText) => {
      set({
        aiDrawerOpen: true,
        pageMenuOpen: false,
        quickMenuOpen: false,
        searchOverlayOpen: false,
        aiPendingQuote: promptText,
      });
    },

    setAiPendingQuote: (text) => set({ aiPendingQuote: text }),

    updateAutomationPermissions: (patch) => {
      set((s) => ({
        automationPermissions: { ...s.automationPermissions, ...patch },
      }));
    },

    appendAutomationLog: (log) => {
      const item: AutomationLogEntry = {
        ...log,
        id: crypto.randomUUID(),
        timestamp: Date.now(),
      };
      set((s) => ({
        automationLogs: [item, ...s.automationLogs].slice(0, 100),
      }));
    },

    clearAutomationLogs: () => set({ automationLogs: [] }),
    setAutomationRunning: (running) => set({ automationRunning: running }),

    setUiOverlay: (key, open) => {
      set((s) => {
        const next: Partial<BrowserStoreState> = { [key]: open };
        if (open) {
          if (key !== 'pageMenuOpen') next.pageMenuOpen = false;
          if (key !== 'quickMenuOpen') next.quickMenuOpen = false;
          if (key === 'tabManagerOpen') {
            const activeTab = s.tabs.find((t) => t.id === s.activeTabId);
            next.tabManagerFilter = activeTab?.isPrivate ? 'private' : 'normal';
          }
        }
        return next;
      });
    },

    setTabManagerFilter: (filter) => set({ tabManagerFilter: filter }),
    setFindQuery: (query) => set({ findQuery: query }),

    showToast: (message, actionLabel, onAction) => {
      const id = crypto.randomUUID();
      set({ toast: { id, message, actionLabel, onAction } });
      window.setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null });
        }
      }, 3600);
    },

    dismissToast: () => set({ toast: null }),
  };
});
