import type {
  GmXhrDetails,
  GmXhrResponse,
  UserscriptCachedResource,
  UserscriptLogEntry,
  UserscriptRecord,
  UserscriptSettings,
} from '../types/userscript';
import {
  gmDeleteValue,
  gmGetValue,
  gmListValues,
  gmSetValue,
} from './userscriptStorage';
import { isAndroidNativeUserscripts, nativeUserscriptRequest } from './nativeUserscriptBridge';

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function fetchRemoteScript(
  url: string,
  httpsOnly: boolean,
): Promise<{ finalUrl: string; source: string; contentType: string; size: number }> {
  if (isAndroidNativeUserscripts()) {
    const response = await nativeUserscriptRequest({ url, method: 'GET', responseType: 'text', httpsOnly });
    if (!response.ok || response.status < 200 || response.status >= 300) {
      throw new Error(response.error || `HTTP ${response.status} fetching script`);
    }
    return {
      finalUrl: response.finalUrl || url,
      source: response.responseText,
      contentType: response.contentType || 'application/javascript',
      size: new TextEncoder().encode(response.responseText).length,
    };
  }
  const res = await fetch(
    `/api/userscripts/fetch-script?url=${encodeURIComponent(url)}&httpsOnly=${String(httpsOnly)}`,
  );
  const data = (await res.json()) as {
    ok: boolean;
    finalUrl?: string;
    source?: string;
    contentType?: string;
    size?: number;
    error?: string;
  };
  if (!res.ok || !data.ok || typeof data.source !== 'string') {
    throw new Error(data.error || `HTTP ${res.status} fetching script`);
  }
  return {
    finalUrl: data.finalUrl || url,
    source: data.source,
    contentType: data.contentType || 'application/javascript',
    size: data.size || data.source.length,
  };
}

export async function fetchRemoteResource(
  url: string,
  httpsOnly: boolean,
): Promise<{ finalUrl: string; dataUrl: string; contentType: string; size: number }> {
  if (isAndroidNativeUserscripts()) {
    const response = await nativeUserscriptRequest({ url, method: 'GET', responseType: 'blob', httpsOnly });
    if (!response.ok || response.status < 200 || response.status >= 300 || !response.base64) {
      throw new Error(response.error || `HTTP ${response.status} fetching resource`);
    }
    return {
      finalUrl: response.finalUrl || url,
      dataUrl: `data:${response.contentType || 'application/octet-stream'};base64,${response.base64}`,
      contentType: response.contentType || 'application/octet-stream',
      size: Math.floor(response.base64.length * 3 / 4),
    };
  }
  const res = await fetch(
    `/api/userscripts/fetch-resource?url=${encodeURIComponent(url)}&httpsOnly=${String(httpsOnly)}`,
  );
  const data = (await res.json()) as {
    ok: boolean;
    finalUrl?: string;
    dataUrl?: string;
    contentType?: string;
    size?: number;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.dataUrl) {
    throw new Error(data.error || `HTTP ${res.status} fetching resource`);
  }
  return {
    finalUrl: data.finalUrl || url,
    dataUrl: data.dataUrl,
    contentType: data.contentType || 'application/octet-stream',
    size: data.size || 0,
  };
}

export async function executeGmXhr(
  details: GmXhrDetails,
  httpsOnly: boolean,
): Promise<GmXhrResponse> {
  const responseType = details.responseType || 'text';

  if (isAndroidNativeUserscripts()) {
    details.onprogress?.({ loaded: 0, total: 0, lengthComputable: false });
    const payload = await nativeUserscriptRequest({
      url: details.url,
      method: details.method || 'GET',
      headers: details.headers,
      data: details.data,
      timeout: details.timeout || 10000,
      responseType,
      httpsOnly,
    });
    if (!payload.ok || payload.status < 200 || payload.status >= 400) {
      if (payload.timedOut) details.ontimeout?.();
      else details.onerror?.({ error: payload.error || `HTTP ${payload.status}`, status: payload.status });
      throw new Error(payload.error || `GM_xmlhttpRequest failed (HTTP ${payload.status})`);
    }
    let parsedResponse: unknown = payload.responseText || '';
    if (responseType === 'json') {
      try { parsedResponse = JSON.parse(payload.responseText || 'null'); } catch { parsedResponse = null; }
    } else if (responseType === 'arraybuffer' && payload.base64) {
      parsedResponse = decodeBase64ToBytes(payload.base64).buffer;
    } else if (responseType === 'blob' && payload.base64) {
      parsedResponse = new Blob([decodeBase64ToBytes(payload.base64).buffer as ArrayBuffer], {
        type: payload.contentType || 'application/octet-stream',
      });
    }
    const finalResponse: GmXhrResponse = {
      status: payload.status,
      statusText: payload.statusText || '',
      finalUrl: payload.finalUrl || details.url,
      responseHeaders: payload.responseHeaders || '',
      responseText: payload.responseText || '',
      response: parsedResponse,
    };
    const byteLength = payload.base64 ? Math.floor(payload.base64.length * 3 / 4) : finalResponse.responseText.length;
    details.onprogress?.({ loaded: byteLength, total: byteLength, lengthComputable: true });
    details.onload?.(finalResponse);
    return finalResponse;
  }

  try {
    details.onprogress?.({ loaded: 0, total: 0, lengthComputable: false });

    const res = await fetch('/api/userscripts/xhr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: details.method || 'GET',
        url: details.url,
        headers: details.headers,
        data: details.data,
        timeout: details.timeout || 10000,
        responseType,
        httpsOnly,
      }),
    });

    const payload = (await res.json()) as {
      ok: boolean;
      status?: number;
      statusText?: string;
      finalUrl?: string;
      contentType?: string;
      responseHeaders?: string;
      responseText?: string;
      base64?: string;
      byteLength?: number;
      timeout?: boolean;
      error?: string;
    };

    if (!res.ok || !payload.ok) {
      if (payload.timeout) {
        details.ontimeout?.();
      } else {
        details.onerror?.({ error: payload.error || `HTTP ${res.status}`, status: res.status });
      }
      throw new Error(payload.error || `GM_xmlhttpRequest failed (HTTP ${res.status})`);
    }

    let parsedResponse: unknown = payload.responseText || '';
    if (responseType === 'json') {
      try {
        parsedResponse = JSON.parse(payload.responseText || 'null');
      } catch {
        parsedResponse = null;
      }
    } else if (responseType === 'arraybuffer' && payload.base64) {
      parsedResponse = decodeBase64ToBytes(payload.base64).buffer;
    } else if (responseType === 'blob' && payload.base64) {
      const bytes = decodeBase64ToBytes(payload.base64);
      parsedResponse = new Blob([bytes.buffer as ArrayBuffer], {
        type: payload.contentType || 'application/octet-stream',
      });
    }

    const finalResponse: GmXhrResponse = {
      status: payload.status ?? 200,
      statusText: payload.statusText || 'OK',
      finalUrl: payload.finalUrl || details.url,
      responseHeaders: payload.responseHeaders || '',
      responseText: payload.responseText || '',
      response: parsedResponse,
    };

    details.onprogress?.({
      loaded: payload.byteLength || finalResponse.responseText.length,
      total: payload.byteLength || finalResponse.responseText.length,
      lengthComputable: true,
    });
    details.onload?.(finalResponse);
    return finalResponse;
  } catch (err) {
    if (err instanceof TypeError) {
      details.onerror?.({ error: err.message });
    }
    throw err;
  }
}

/**
 * Generates the exact wrapped JavaScript payload that Android WebView (IfieWebViewManager)
 * or a host page injects according to @grant, @noframes, @require, @resource, and @run-at.
 */
export function buildInjectedScriptSource(
  script: UserscriptRecord,
  settings: UserscriptSettings,
  resourceMap: Record<string, string>,
  requireSources: string[],
): string {
  const grants = script.metadata.grants;
  const isGrantNone = grants.length === 1 && grants[0] === 'none';

  const gmInfo = JSON.stringify({
    scriptHandler: 'Ifie',
    version: '1.0.0',
    scriptMetaStr: script.metadata.rawHeader,
    script: {
      name: script.metadata.name,
      namespace: script.metadata.namespace,
      version: script.metadata.version,
      description: script.metadata.description,
      author: script.metadata.author,
      matches: script.metadata.matches,
      includes: script.metadata.includes,
      excludes: script.metadata.excludes,
      runAt: script.metadata.runAt,
      grants,
      noframes: script.metadata.noframes,
    },
  });

  const frameGuard = script.metadata.noframes
    ? `if (window.self !== window.top) { return; }`
    : '';

  const requiresBlock = requireSources.map((src, idx) => `/* @require #${idx + 1} */\n${src}`).join('\n;\n');

  if (isGrantNone) {
    return `(function(){
  'use strict';
  ${frameGuard}
  try {
    ${requiresBlock}
    ${script.sourceCode}
  } catch (__ifieErr) {
    if (window.IfieGmBridge && typeof window.IfieGmBridge.log === 'function') {
      window.IfieGmBridge.log(${JSON.stringify(script.id)}, 'error', String(__ifieErr && __ifieErr.stack || __ifieErr));
    }
  }
})();`;
  }

  const hasGrant = (g: string) => grants.includes(g as UserscriptRecord['metadata']['grants'][number]);
  const resJson = JSON.stringify(resourceMap);

  return `(function(){
  'use strict';
  ${frameGuard}
  var __scriptId = ${JSON.stringify(script.id)};
  var __resources = ${resJson};
  var __bridge = window.IfieGmBridge || null;
  var __realWindow = window;
  var GM_info = ${gmInfo};

  var __gmLog = function() {
    var parts = Array.prototype.slice.call(arguments).map(function(a) {
      try { return typeof a === 'object' ? JSON.stringify(a) : String(a); } catch (e) { return String(a); }
    });
    if (__bridge && __bridge.log) __bridge.log(__scriptId, 'log', parts.join(' '));
  };

  ${hasGrant('GM_log') ? 'var GM_log = __gmLog;' : ''}
  ${
    hasGrant('GM_addStyle')
      ? `var GM_addStyle = function(css) {
    var el = document.createElement('style');
    el.setAttribute('data-ifie-script', __scriptId);
    el.textContent = String(css || '');
    (document.head || document.documentElement).appendChild(el);
    return el;
  };`
      : ''
  }
  ${
    hasGrant('GM_getValue')
      ? `var GM_getValue = function(k, def) {
    if (__bridge && __bridge.getValue) {
      var raw = __bridge.getValue(__scriptId, String(k));
      if (raw === null || raw === undefined || raw === '__IFIE_UNDEF__') return def;
      try { return JSON.parse(raw); } catch (e) { return raw; }
    }
    return def;
  };`
      : ''
  }
  ${
    hasGrant('GM_setValue')
      ? `var GM_setValue = function(k, v) {
    if (__bridge && __bridge.setValue) {
      __bridge.setValue(__scriptId, String(k), JSON.stringify(v));
    }
  };`
      : ''
  }
  ${
    hasGrant('GM_deleteValue')
      ? `var GM_deleteValue = function(k) {
    if (__bridge && __bridge.deleteValue) __bridge.deleteValue(__scriptId, String(k));
  };`
      : ''
  }
  ${
    hasGrant('GM_listValues')
      ? `var GM_listValues = function() {
    if (__bridge && __bridge.listValues) {
      try { return JSON.parse(__bridge.listValues(__scriptId)); } catch (e) { return []; }
    }
    return [];
  };`
      : ''
  }
  ${
    hasGrant('GM_getResourceURL')
      ? `var GM_getResourceURL = function(name) { return __resources[name] || ''; };`
      : ''
  }
  ${
    hasGrant('GM_openInTab')
      ? `var GM_openInTab = function(url, opts) {
    if (__bridge && __bridge.openInTab) __bridge.openInTab(String(url), JSON.stringify(opts || {}));
  };`
      : ''
  }
  ${
    hasGrant('GM_notification')
      ? `var GM_notification = function(details) {
    var payload = typeof details === 'string' ? { text: details } : (details || {});
    if (__bridge && __bridge.notify) __bridge.notify(__scriptId, JSON.stringify(payload));
  };`
      : ''
  }
  ${
    hasGrant('GM_xmlhttpRequest')
      ? `var GM_xmlhttpRequest = function(details) {
    if (__bridge && __bridge.xmlHttpRequest) {
      var reqId = 'xhr_' + Date.now() + '_' + Math.random().toString(36).slice(2);
      window.__ifieXhrCallbacks = window.__ifieXhrCallbacks || {};
      window.__ifieXhrCallbacks[reqId] = details;
      __bridge.xmlHttpRequest(reqId, __scriptId, JSON.stringify({
        method: details.method || 'GET',
        url: details.url,
        headers: details.headers || {},
        data: details.data || null,
        timeout: details.timeout || 10000,
        responseType: details.responseType || 'text'
      }));
    }
  };`
      : ''
  }
  ${hasGrant('unsafeWindow') ? 'var unsafeWindow = __realWindow;' : 'var unsafeWindow = undefined;'}

  var __sandboxShadow = Object.create(null);
  var window = new Proxy(__realWindow, {
    get: function(target, prop) {
      if (prop in __sandboxShadow) return __sandboxShadow[prop];
      var val = Reflect.get(target, prop);
      return typeof val === 'function' ? val.bind(target) : val;
    },
    set: function(target, prop, value) {
      __sandboxShadow[prop] = value;
      return true;
    }
  });
  ${
    settings.routeConsoleToGmLog
      ? `var console = { log: __gmLog, info: __gmLog, warn: __gmLog, error: __gmLog, debug: __gmLog };`
      : ''
  }

  try {
    ${requiresBlock}
    ${script.sourceCode}
  } catch (__ifieErr) {
    if (__bridge && __bridge.log) {
      __bridge.log(__scriptId, 'error', String(__ifieErr && __ifieErr.stack || __ifieErr));
    }
  }
})();`;
}

export interface RunScriptResult {
  ok: boolean;
  logs: Array<{ level: UserscriptLogEntry['level']; message: string }>;
  injectedStyles: string[];
  error?: string;
  durationMs: number;
}

/**
 * Executes a userscript cleanly in the IFIE Web runtime with real GM_* bindings.
 * Uses an async sandbox wrapper and tracks logs, injected styles, storage writes,
 * GM_xmlhttpRequest via backend proxy, notifications, and tab openings.
 */
export async function runUserscriptInWebSandbox(params: {
  script: UserscriptRecord;
  settings: UserscriptSettings;
  targetUrl: string;
  resourceCache: Record<string, UserscriptCachedResource>;
  onOpenTab: (url: string, active?: boolean) => void;
  onNotify: (title: string, text: string) => void;
}): Promise<RunScriptResult> {
  const { script, settings, targetUrl, resourceCache, onOpenTab, onNotify } = params;
  const started = performance.now();
  const logs: RunScriptResult['logs'] = [];
  const injectedStyles: string[] = [];
  const grants = script.metadata.grants;
  const isGrantNone = grants.length === 1 && grants[0] === 'none';
  const has = (g: string) => grants.includes(g as UserscriptRecord['metadata']['grants'][number]);

  const recordLog = (level: UserscriptLogEntry['level'], args: unknown[]) => {
    const msg = args
      .map((a) => {
        if (typeof a === 'string') return a;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(' ');
    logs.push({ level, message: msg });
  };

  // Pre-fetch @require sequentially if missing from cache
  const requireSources: string[] = [];
  for (const reqUrl of script.metadata.requires) {
    try {
      const cached = resourceCache[reqUrl];
      if (cached?.data) {
        requireSources.push(cached.data);
      } else {
        const fetched = await fetchRemoteScript(reqUrl, settings.enforceHttpsOnly);
        requireSources.push(fetched.source);
        recordLog('info', [`Loaded @require: ${reqUrl} (${fetched.size} bytes)`]);
      }
    } catch (err) {
      const msg = `@require gagal dimuat (${reqUrl}): ${err instanceof Error ? err.message : 'Network error'}`;
      recordLog('error', [msg]);
      return {
        ok: false,
        logs,
        injectedStyles,
        error: msg,
        durationMs: Math.round(performance.now() - started),
      };
    }
  }

  // Build resource map from cache
  const resourceMap: Record<string, string> = {};
  for (const r of script.metadata.resources) {
    if (resourceCache[r.url]?.data) {
      resourceMap[r.name] = resourceCache[r.url].data;
    } else {
      try {
        const fetched = await fetchRemoteResource(r.url, settings.enforceHttpsOnly);
        resourceMap[r.name] = fetched.dataUrl;
      } catch (err) {
        recordLog('warn', [`@resource "${r.name}" gagal di-fetch: ${err instanceof Error ? err.message : 'Error'}`]);
      }
    }
  }

  const gmInfo = {
    scriptHandler: 'Ifie',
    version: '1.0.0',
    scriptMetaStr: script.metadata.rawHeader,
    script: {
      name: script.metadata.name,
      namespace: script.metadata.namespace,
      version: script.metadata.version,
      description: script.metadata.description,
      author: script.metadata.author,
      matches: script.metadata.matches,
      includes: script.metadata.includes,
      excludes: script.metadata.excludes,
      runAt: script.metadata.runAt,
      grants,
      noframes: script.metadata.noframes,
    },
  };

  const sandboxShadow: Record<string, unknown> = {};
  const shadowWindow = new Proxy(window, {
    get(target, prop) {
      if (typeof prop === 'string' && Object.prototype.hasOwnProperty.call(sandboxShadow, prop)) {
        return sandboxShadow[prop];
      }
      const val = Reflect.get(target, prop);
      return typeof val === 'function' ? val.bind(target) : val;
    },
    set(_target, prop, value) {
      if (typeof prop === 'string') {
        sandboxShadow[prop] = value;
      }
      return true;
    },
  });

  const pendingPromises: Promise<unknown>[] = [];

  const gmConsole = {
    log: (...args: unknown[]) => recordLog('log', args),
    info: (...args: unknown[]) => recordLog('info', args),
    warn: (...args: unknown[]) => recordLog('warn', args),
    error: (...args: unknown[]) => recordLog('error', args),
    debug: (...args: unknown[]) => {
      if (settings.enableDebugging) recordLog('info', args);
    },
  };

  const gmBindings: Record<string, unknown> = {
    GM_info: gmInfo,
    GM_log: !isGrantNone && has('GM_log') ? (...args: unknown[]) => recordLog('log', args) : undefined,
    GM_addStyle:
      !isGrantNone && has('GM_addStyle')
        ? (css: string) => {
            const styleStr = String(css || '');
            injectedStyles.push(styleStr);
            recordLog('info', [`GM_addStyle injected ${styleStr.length} chars of CSS`]);
            const el = document.createElement('style');
            el.setAttribute('data-ifie-script-preview', script.id);
            el.textContent = styleStr;
            return el;
          }
        : undefined,
    GM_getValue:
      !isGrantNone && has('GM_getValue')
        ? (k: string, def?: unknown) => gmGetValue(script.id, String(k), def)
        : undefined,
    GM_setValue:
      !isGrantNone && has('GM_setValue')
        ? (k: string, v: unknown) => {
            gmSetValue(script.id, String(k), v);
            recordLog('info', [`GM_setValue("${k}") saved`]);
          }
        : undefined,
    GM_deleteValue:
      !isGrantNone && has('GM_deleteValue')
        ? (k: string) => {
            gmDeleteValue(script.id, String(k));
            recordLog('info', [`GM_deleteValue("${k}") removed`]);
          }
        : undefined,
    GM_listValues:
      !isGrantNone && has('GM_listValues') ? () => gmListValues(script.id) : undefined,
    GM_getResourceURL:
      !isGrantNone && has('GM_getResourceURL') ? (name: string) => resourceMap[name] || '' : undefined,
    GM_openInTab:
      !isGrantNone && has('GM_openInTab')
        ? (url: string, opts?: { active?: boolean }) => {
            if (/^https?:\/\//i.test(url)) {
              onOpenTab(url, opts?.active !== false);
              recordLog('info', [`GM_openInTab: ${url}`]);
            }
          }
        : undefined,
    GM_notification:
      !isGrantNone && has('GM_notification')
        ? (details: string | { title?: string; text?: string }) => {
            const title =
              typeof details === 'string'
                ? script.metadata.name
                : details?.title || script.metadata.name;
            const text =
              typeof details === 'string' ? details : details?.text || '';
            onNotify(title, text);
            recordLog('info', [`GM_notification: ${title} — ${text}`]);
          }
        : undefined,
    GM_xmlhttpRequest:
      !isGrantNone && has('GM_xmlhttpRequest')
        ? (details: GmXhrDetails) => {
            const p = executeGmXhr(details, settings.enforceHttpsOnly)
              .then((res) => {
                recordLog('info', [`GM_xmlhttpRequest ${details.method || 'GET'} ${details.url} -> HTTP ${res.status}`]);
              })
              .catch((err) => {
                recordLog('error', [`GM_xmlhttpRequest error: ${err instanceof Error ? err.message : String(err)}`]);
              });
            pendingPromises.push(p);
          }
        : undefined,
    unsafeWindow: !isGrantNone && has('unsafeWindow') ? window : undefined,
    window: isGrantNone ? window : shadowWindow,
    console: !isGrantNone && settings.routeConsoleToGmLog ? gmConsole : console,
    __targetUrl: targetUrl,
  };

  try {
    const argNames = Object.keys(gmBindings);
    const argValues = Object.values(gmBindings);
    const combinedCode = `${requireSources.join('\n;\n')}\n;\n${script.sourceCode}`;

    // Execute inside strict-mode async wrapper scoped to granted APIs only
    const runner = new Function(
      ...argNames,
      `"use strict"; return (async () => {\n${combinedCode}\n})();`,
    ) as (...args: unknown[]) => Promise<unknown>;

    const execPromise = runner(...argValues);
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Script execution timed out after 8s')), 8000),
    );
    await Promise.race([execPromise, timeoutPromise]);

    if (pendingPromises.length > 0) {
      await Promise.race([
        Promise.allSettled(pendingPromises),
        new Promise((resolve) => setTimeout(resolve, 10000)),
      ]);
    }

    return {
      ok: true,
      logs,
      injectedStyles,
      durationMs: Math.round(performance.now() - started),
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    recordLog('error', [errorMsg]);
    return {
      ok: false,
      logs,
      injectedStyles,
      error: errorMsg,
      durationMs: Math.round(performance.now() - started),
    };
  }
}
