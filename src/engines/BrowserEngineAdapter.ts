import type { ExtractedPageData, TabRenderMode } from '../types/browser';

export type EnginePlatform = 'web' | 'android-webview';

export interface EngineNavigationRequest {
  tabId: string;
  url: string;
  desktopMode: boolean;
  isPrivate: boolean;
  javaScriptEnabled: boolean;
  preferReader?: boolean;
}

export interface EngineNavigationResult {
  finalUrl: string;
  title: string;
  favicon?: string;
  isHttps: boolean;
  renderMode: TabRenderMode;
  frameAllowed: boolean;
  frameBlockReason?: string;
  readerData?: ExtractedPageData;
  error?: string;
}

export interface EngineCapabilities {
  platform: EnginePlatform;
  supportsFullWebFrame: boolean;
  supportsNativeBackNavigation: boolean;
  supportsLocalCookiesIsolation: boolean;
  supportsNativeDownloads: boolean;
  supportsDirectDomAutomation: boolean;
  notes: string;
}

export interface BrowserEngineAdapter {
  readonly platform: EnginePlatform;
  getCapabilities(): EngineCapabilities;
  createTabSession(tabId: string, isPrivate: boolean): Promise<void>;
  destroyTabSession(tabId: string): Promise<void>;
  suspendTabSession(tabId: string): Promise<void>;
  resumeTabSession(tabId: string): Promise<void>;
  navigate(req: EngineNavigationRequest): Promise<EngineNavigationResult>;
  extractReaderContent(url: string, desktopMode: boolean): Promise<ExtractedPageData>;
  reload(tabId: string, url: string, desktopMode: boolean): Promise<EngineNavigationResult>;
  stopLoading(tabId: string): void;
  setZoom(tabId: string, zoomLevel: number): Promise<void>;
  clearSessionData(options: { cookies: boolean; cache: boolean; privateOnly?: boolean }): Promise<void>;
}
