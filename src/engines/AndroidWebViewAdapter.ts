import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AutomationPermissions, ExtractedPageData } from '../types/browser';
import { getDisplayHost, getInternalTitle, isInternalUrl } from '../utils/url';
import type {
  BrowserEngineAdapter,
  EngineCapabilities,
  EngineNavigationRequest,
  EngineNavigationResult,
} from './BrowserEngineAdapter';

export interface NativeWebViewNavigationEvent {
  tabId: string;
  url: string;
  title: string;
  progress: number;
}

export interface IfieCapacitorWebViewPlugin {
  addListener(eventName: 'navigationChanged', listener: (event: NativeWebViewNavigationEvent) => void): Promise<{ remove(): Promise<void> }>;
  setViewport(options: { tabId: string; left: number; top: number; width: number; height: number; visible: boolean }): Promise<void>;
  setActiveTab(options: { tabId: string }): Promise<void>;
  goBack(options: { tabId: string }): Promise<{ didNavigate: boolean }>;
  goForward(options: { tabId: string }): Promise<{ didNavigate: boolean }>;
  addListener(eventName: 'loadingProgress' | 'loadingState' | 'popupRequested' | 'downloadStarted' | 'downloadFailed', listener: (event: NativeWebViewNavigationEvent) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'userscriptOpenTab', listener: (event: { url: string; active: boolean }) => void): Promise<{ remove(): Promise<void> }>;
  createTab(options: { tabId: string; isPrivate: boolean }): Promise<void>;
  destroyTab(options: { tabId: string }): Promise<void>;
  suspendTab(options: { tabId: string }): Promise<void>;
  resumeTab(options: { tabId: string }): Promise<void>;
  navigate(options: {
    tabId: string;
    url: string;
    desktopMode: boolean;
    javaScriptEnabled: boolean;
  }): Promise<{
    finalUrl: string;
    title: string;
    favicon?: string;
    isHttps: boolean;
  }>;
  extractPageContent(options: { tabId: string }): Promise<ExtractedPageData>;
  reload(options: { tabId: string }): Promise<void>;
  stopLoading(options: { tabId: string }): Promise<void>;
  setZoom(options: { tabId: string; zoomLevel: number }): Promise<void>;
  downloadFile(options: { tabId: string; url: string; filename: string }): Promise<{ downloadId: number }>;
  getDownloadStatus(options: { downloadId: number }): Promise<{ status: 'queued' | 'downloading' | 'completed' | 'failed'; totalBytes: number; receivedBytes: number; reason: number; localUri?: string | null }>;
  openDownloadedFile(options: { uri: string; mimeType?: string }): Promise<void>;
  executeAutomationStep(options: { tabId: string; action: string; targetUrl?: string; selector?: string; value?: string; waitMs?: number; approved?: boolean; permissions: AutomationPermissions }): Promise<{ ok: boolean; action?: string; durationMs?: number; summary?: string; requiresConfirmation?: boolean; blockedByPolicy?: boolean; data?: unknown; clientInstruction?: { type: string; value: string }; error?: string }>;
  clearBrowsingData(options: {
    cookies: boolean;
    cache: boolean;
    privateOnly?: boolean;
  }): Promise<void>;
}

export const IfieWebView = registerPlugin<IfieCapacitorWebViewPlugin>('IfieWebView');

let activeNativeTabId = 'active';
export function setAndroidActiveTabId(tabId: string): void {
  activeNativeTabId = tabId;
}

export function getAndroidWebViewPlugin(): IfieCapacitorWebViewPlugin | undefined {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' ? IfieWebView : undefined;
}

export class AndroidWebViewAdapter implements BrowserEngineAdapter {
  readonly platform = 'android-webview' as const;

  private getPlugin(): IfieCapacitorWebViewPlugin | undefined {
    return getAndroidWebViewPlugin();
  }

  getCapabilities(): EngineCapabilities {
    const pluginReady = Boolean(this.getPlugin());
    return {
      platform: 'android-webview',
      supportsFullWebFrame: true,
      supportsNativeBackNavigation: true,
      supportsLocalCookiesIsolation: true,
      supportsNativeDownloads: true,
      supportsDirectDomAutomation: true,
      notes: pluginReady
        ? 'Connected to native Android WebView (IfieWebView Capacitor plugin). Browsing runs locally on device.'
        : 'Android WebView bridge configured; waiting for Capacitor native shell.',
    };
  }

  async createTabSession(tabId: string, isPrivate: boolean): Promise<void> {
    await this.getPlugin()?.createTab({ tabId, isPrivate });
  }

  async destroyTabSession(tabId: string): Promise<void> {
    await this.getPlugin()?.destroyTab({ tabId });
  }

  async suspendTabSession(tabId: string): Promise<void> {
    await this.getPlugin()?.suspendTab({ tabId });
  }

  async resumeTabSession(tabId: string): Promise<void> {
    await this.getPlugin()?.resumeTab({ tabId });
  }

  async navigate(req: EngineNavigationRequest): Promise<EngineNavigationResult> {
    activeNativeTabId = req.tabId;
    if (isInternalUrl(req.url)) {
      return {
        finalUrl: req.url,
        title: getInternalTitle(req.url),
        isHttps: true,
        renderMode: 'internal',
        frameAllowed: true,
      };
    }

    const plugin = this.getPlugin();
    if (!plugin) {
      return {
        finalUrl: req.url,
        title: getDisplayHost(req.url),
        isHttps: req.url.startsWith('https://'),
        renderMode: 'reader',
        frameAllowed: false,
        error: 'IfieWebView native plugin is unavailable outside Android APK runtime.',
      };
    }

    const result = await plugin.navigate({
      tabId: req.tabId,
      url: req.url,
      desktopMode: req.desktopMode,
      javaScriptEnabled: req.javaScriptEnabled,
    });

    return {
      finalUrl: result.finalUrl,
      title: result.title || getDisplayHost(result.finalUrl),
      favicon: result.favicon,
      isHttps: result.isHttps,
      renderMode: 'iframe',
      frameAllowed: true,
    };
  }

  async extractReaderContent(_url: string, _desktopMode: boolean): Promise<ExtractedPageData> {
    const plugin = this.getPlugin();
    if (!plugin) {
      throw new Error('Native WebView plugin unavailable');
    }
    return plugin.extractPageContent({ tabId: activeNativeTabId });
  }

  async reload(
    tabId: string,
    url: string,
    desktopMode: boolean,
  ): Promise<EngineNavigationResult> {
    const plugin = this.getPlugin();
    if (plugin) {
      await plugin.reload({ tabId });
    }
    return this.navigate({
      tabId,
      url,
      desktopMode,
      isPrivate: false,
      javaScriptEnabled: true,
    });
  }

  stopLoading(tabId: string): void {
    void this.getPlugin()?.stopLoading({ tabId });
  }

  async setZoom(tabId: string, zoomLevel: number): Promise<void> {
    await this.getPlugin()?.setZoom({ tabId, zoomLevel });
  }

  async clearSessionData(options: {
    cookies: boolean;
    cache: boolean;
    privateOnly?: boolean;
  }): Promise<void> {
    await this.getPlugin()?.clearBrowsingData(options);
  }
}
