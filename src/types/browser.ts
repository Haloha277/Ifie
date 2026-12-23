export type ThemeMode = 'system' | 'light' | 'dark';
export type AddressBarPosition = 'top' | 'bottom';
export type ScrollBehaviorMode = 'never_hide' | 'hide_on_scroll' | 'hide_address_only';
export type SearchEngineId =
  | 'google'
  | 'duckduckgo'
  | 'bing'
  | 'ecosia'
  | 'startpage'
  | 'qwant'
  | 'wikipedia';

export type SecureDnsProvider = 'auto' | 'cloudflare' | 'google' | 'quad9';
export type CookiePolicy = 'allow' | 'block_third_party' | 'block_all';
export type WallpaperId = 'obsidian' | 'celestial' | 'slate' | 'aurora' | 'minimal';

export type TabRenderMode = 'internal' | 'iframe' | 'reader' | 'offline';

export type InternalRoute =
  | 'ifie://home'
  | 'ifie://bookmarks'
  | 'ifie://history'
  | 'ifie://downloads'
  | 'ifie://offline'
  | 'ifie://settings'
  | 'ifie://extensions'
  | 'ifie://userscripts'
  | 'ifie://automation'
  | 'ifie://vpn';

export interface ExtractedPageData {
  url: string;
  title: string;
  description: string;
  canonicalUrl?: string;
  favicon?: string;
  contentType: string;
  frameAllowed: boolean;
  frameBlockReason?: string;
  headings: Array<{ level: number; text: string }>;
  paragraphs: string[];
  links: Array<{ text: string; href: string }>;
  forms: Array<{
    id?: string;
    action: string;
    method: string;
    hasPasswordField: boolean;
    fields: Array<{ name: string; type: string; placeholder?: string }>;
  }>;
  textContent: string;
  wordCount: number;
  readingTimeMinutes: number;
  isJson?: boolean;
  jsonPreview?: string;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  isPrivate: boolean;
  isPinned: boolean;
  isSuspended: boolean;
  isLoading: boolean;
  loadProgress: number;
  isHttps: boolean;
  historyStack: string[];
  historyIndex: number;
  zoomLevel: number;
  desktopMode: boolean;
  darkWebOverride: boolean;
  renderMode: TabRenderMode;
  frameAllowed: boolean;
  frameBlockReason?: string;
  readerData?: ExtractedPageData;
  error?: string;
  lastActiveAt: number;
  previewSummary?: string;
}

export interface ClosedTabRecord {
  title: string;
  url: string;
  favicon?: string;
  closedAt: number;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  folder: string;
  isFavorite: boolean;
  createdAt: number;
  favicon?: string;
}

export interface HistoryEntry {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
  visitCount: number;
  type: 'web' | 'ai';
  favicon?: string;
}

export type DownloadCategory = 'all' | 'image' | 'video' | 'audio' | 'document' | 'other';
export type DownloadStatus = 'queued' | 'downloading' | 'completed' | 'failed' | 'canceled';

export interface DownloadItem {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  category: DownloadCategory;
  totalBytes: number;
  receivedBytes: number;
  progress: number;
  status: DownloadStatus;
  createdAt: number;
  error?: string;
  blobUrl?: string;
  androidIntentAction?: string;
  nativeDownloadId?: number;
  localUri?: string;
}

export interface OfflinePageItem {
  id: string;
  url: string;
  title: string;
  description: string;
  savedAt: number;
  wordCount: number;
  pageData: ExtractedPageData;
}

export interface BrowserSettings {
  searchEngine: SearchEngineId;
  homepage: string;
  theme: ThemeMode;
  accentColor: string;
  wallpaper: WallpaperId;
  fontScale: number;
  nightMode: boolean;
  darkWebPages: boolean;
  showTabBar: boolean;
  addressBarPosition: AddressBarPosition;
  scrollBehavior: ScrollBehaviorMode;
  javaScriptEnabled: boolean;
  desktopSiteDefault: boolean;
  httpsFirst: boolean;
  adBlockerEnabled: boolean;
  trackerBlockerEnabled: boolean;
  dataSaverEnabled: boolean;
  vpnGuardEnabled: boolean;
  popupBlockerEnabled: boolean;
  safeBrowsingEnabled: boolean;
  cookiePolicy: CookiePolicy;
  secureDns: SecureDnsProvider;
  askBeforeDownload: boolean;
  downloadFolder: string;
  tabSuspensionEnabled: boolean;
  defaultZoom: number;
  forceZoom: boolean;
  clearOnExit: boolean;
  toolbarShortcuts: string[];
}

export type ExtensionPermission = 'tabs' | 'pageReader' | 'storage' | 'appearance' | 'links';

export interface BrowserExtension {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  enabled: boolean;
  permissions: ExtensionPermission[];
  settings: Record<string, boolean | string | number>;
  storage: Record<string, string>;
  capabilitiesSummary: string;
}

export interface AutomationPermissions {
  allowRead: boolean;
  allowInteract: boolean;
  allowNavigate: boolean;
  allowSnapshot: boolean;
}

export interface AutomationLogEntry {
  id: string;
  timestamp: number;
  action: string;
  target: string;
  status: 'success' | 'blocked' | 'error' | 'pending_approval';
  detail: string;
  durationMs?: number;
}

export interface AiChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  model?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  contextTitle?: string;
  error?: boolean;
}
