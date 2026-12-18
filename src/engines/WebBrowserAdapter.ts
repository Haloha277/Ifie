import type { ExtractedPageData } from '../types/browser';
import { getDisplayHost, getInternalTitle, isInternalUrl, isSafeHttpUrl } from '../utils/url';
import type {
  BrowserEngineAdapter,
  EngineCapabilities,
  EngineNavigationRequest,
  EngineNavigationResult,
} from './BrowserEngineAdapter';

export class WebBrowserAdapter implements BrowserEngineAdapter {
  readonly platform = 'web' as const;
  private inflightControllers = new Map<string, AbortController>();

  getCapabilities(): EngineCapabilities {
    return {
      platform: 'web',
      supportsFullWebFrame: false,
      supportsNativeBackNavigation: false,
      supportsLocalCookiesIsolation: false,
      supportsNativeDownloads: false,
      supportsDirectDomAutomation: false,
      notes:
        'Web runtime uses Live Frame for embed-friendly sites and Safe Reader extraction when X-Frame-Options or CSP frame-ancestors blocks iframe rendering. Full native browsing runs locally when packaged as an Android APK.',
    };
  }

  async createTabSession(_tabId: string, _isPrivate: boolean): Promise<void> {
    // Web sessions manage per-tab navigation state in memory
  }

  async destroyTabSession(tabId: string): Promise<void> {
    this.stopLoading(tabId);
  }

  async suspendTabSession(tabId: string): Promise<void> {
    this.stopLoading(tabId);
  }

  async resumeTabSession(_tabId: string): Promise<void> {
    // Viewport re-mounts frame or cached reader content
  }

  stopLoading(tabId: string): void {
    const controller = this.inflightControllers.get(tabId);
    if (controller) {
      controller.abort();
      this.inflightControllers.delete(tabId);
    }
  }

  async setZoom(_tabId: string, _zoomLevel: number): Promise<void> {
    // Handled by WebViewport CSS zoom/transform scale
  }

  async clearSessionData(_options: {
    cookies: boolean;
    cache: boolean;
    privateOnly?: boolean;
  }): Promise<void> {
    // Web runtime clears local caches and private state via store
  }

  async extractReaderContent(url: string, desktopMode: boolean): Promise<ExtractedPageData> {
    const res = await fetch('/api/browser/reader', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, desktop: desktopMode }),
    });
    const json = (await res.json()) as {
      ok: boolean;
      page?: ExtractedPageData;
      error?: string;
    };
    if (!res.ok || !json.ok || !json.page) {
      throw new Error(json.error || 'Failed to extract readable page content');
    }
    return json.page;
  }

  async navigate(req: EngineNavigationRequest): Promise<EngineNavigationResult> {
    this.stopLoading(req.tabId);

    if (isInternalUrl(req.url)) {
      return {
        finalUrl: req.url,
        title: getInternalTitle(req.url),
        isHttps: true,
        renderMode: 'internal',
        frameAllowed: true,
      };
    }

    if (!isSafeHttpUrl(req.url)) {
      return {
        finalUrl: req.url,
        title: 'Blocked URL',
        isHttps: false,
        renderMode: 'reader',
        frameAllowed: false,
        frameBlockReason: 'Unsafe URL scheme blocked by IFIE security policy.',
        error: 'Only HTTP and HTTPS addresses are supported.',
      };
    }

    const controller = new AbortController();
    this.inflightControllers.set(req.tabId, controller);

    try {
      const inspectParams = new URLSearchParams({
        url: req.url,
        desktop: req.desktopMode ? '1' : '0',
      });

      const inspectRes = await fetch(`/api/browser/inspect?${inspectParams.toString()}`, {
        signal: controller.signal,
      });
      const inspectJson = (await inspectRes.json()) as {
        ok: boolean;
        url?: string;
        title?: string;
        favicon?: string;
        isHttps?: boolean;
        frameAllowed?: boolean;
        frameBlockReason?: string;
        error?: string;
      };

      if (!inspectRes.ok || !inspectJson.ok) {
        return {
          finalUrl: req.url,
          title: getDisplayHost(req.url),
          isHttps: req.url.startsWith('https://'),
          renderMode: 'reader',
          frameAllowed: false,
          frameBlockReason: inspectJson.error || 'Unable to inspect remote server headers.',
          error: inspectJson.error || 'Could not reach target host.',
        };
      }

      const finalUrl = inspectJson.url || req.url;
      const frameAllowed = Boolean(inspectJson.frameAllowed);
      const shouldUseReader = req.preferReader || !frameAllowed;

      let readerData: ExtractedPageData | undefined;
      if (shouldUseReader) {
        try {
          const readerRes = await fetch('/api/browser/reader', {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: finalUrl, desktop: req.desktopMode }),
          });
          const readerJson = (await readerRes.json()) as {
            ok: boolean;
            page?: ExtractedPageData;
          };
          if (readerRes.ok && readerJson.ok && readerJson.page) {
            readerData = readerJson.page;
          }
        } catch {
          // Reader extraction optional fallback
        }
      }

      return {
        finalUrl,
        title: readerData?.title || inspectJson.title || getDisplayHost(finalUrl),
        favicon: readerData?.favicon || inspectJson.favicon,
        isHttps: finalUrl.startsWith('https://'),
        renderMode: shouldUseReader ? 'reader' : 'iframe',
        frameAllowed,
        frameBlockReason: inspectJson.frameBlockReason,
        readerData,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          finalUrl: req.url,
          title: getDisplayHost(req.url),
          isHttps: req.url.startsWith('https://'),
          renderMode: 'reader',
          frameAllowed: false,
          error: 'Navigation stopped by user.',
        };
      }
      return {
        finalUrl: req.url,
        title: getDisplayHost(req.url),
        isHttps: req.url.startsWith('https://'),
        renderMode: 'reader',
        frameAllowed: false,
        error: err instanceof Error ? err.message : 'Navigation error',
      };
    } finally {
      this.inflightControllers.delete(req.tabId);
    }
  }

  async reload(
    tabId: string,
    url: string,
    desktopMode: boolean,
  ): Promise<EngineNavigationResult> {
    return this.navigate({
      tabId,
      url,
      desktopMode,
      isPrivate: false,
      javaScriptEnabled: true,
    });
  }
}
