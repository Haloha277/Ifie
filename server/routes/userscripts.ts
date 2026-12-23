import express from 'express';
import { validateExternalUrl } from '../services/ssrfGuard.ts';

export const userscriptsRouter = express.Router();

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);
const BLOCKED_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'cookie',
  'origin',
  'referer',
  'proxy-authorization',
  'upgrade',
]);

const MAX_BODY_BYTES = 1024 * 1024; // 1MB request body limit
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024; // 4MB response cap
const MAX_SCRIPT_BYTES = 2 * 1024 * 1024; // 2MB userscript / @require cap
const MAX_RESOURCE_BYTES = 1.5 * 1024 * 1024; // 1.5MB @resource cap

function ensureHttpsIfRequired(url: URL, httpsOnly: boolean): string | null {
  if (httpsOnly && url.protocol !== 'https:') {
    return 'HTTPS is required by IFIE privacy settings. Switch target URL to https:// or disable "Enforce HTTPS only".';
  }
  return null;
}

async function safeManualRedirectFetch(
  rawUrl: string,
  init: {
    method: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs: number;
    httpsOnly: boolean;
    maxRedirects?: number;
  },
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = init.maxRedirects ?? 3;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const check = await validateExternalUrl(currentUrl);
    if (!check.valid || !check.url) {
      throw new Error(check.error || 'Blocked external URL');
    }
    const httpsErr = ensureHttpsIfRequired(check.url, init.httpsOnly);
    if (httpsErr) {
      throw new Error(httpsErr);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.timeoutMs);

    try {
      const canHaveBody = hop === 0 && init.method !== 'GET' && init.method !== 'HEAD';
      const response = await fetch(check.url.toString(), {
        method: hop > 0 && (init.method === 'POST' || init.method === 'PUT') ? 'GET' : init.method,
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; IFIE Browser) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          ...(init.headers || {}),
        },
        body: canHaveBody ? init.body : undefined,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return { response, finalUrl: check.url.toString() };
        }
        currentUrl = new URL(location, check.url).toString();
        continue;
      }

      return { response, finalUrl: check.url.toString() };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects while fetching target URL');
}

async function readResponseWithCap(response: Response, capBytes: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > capBytes) {
      throw new Error(`Response exceeded ${Math.round(capBytes / 1024)}KB limit`);
    }
    return buf;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > capBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error(`Response exceeded ${Math.round(capBytes / 1024)}KB limit`);
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * POST /api/userscripts/xhr
 * CORS-bypassing HTTP proxy for GM_xmlhttpRequest on Web mode.
 * Enforces SSRF guards, header sanitization, HTTPS-only option, and body/response caps.
 */
userscriptsRouter.post('/xhr', async (req, res) => {
  const body = req.body as {
    method?: string;
    url?: string;
    headers?: Record<string, string>;
    data?: string;
    timeout?: number;
    responseType?: 'text' | 'json' | 'arraybuffer' | 'blob';
    httpsOnly?: boolean;
  };

  const url = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!url) {
    res.status(400).json({ ok: false, error: 'Target URL is required' });
    return;
  }

  const method = (typeof body?.method === 'string' ? body.method : 'GET').toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    res.status(400).json({ ok: false, error: `Unsupported HTTP method: ${method}` });
    return;
  }

  const reqData = typeof body?.data === 'string' ? body.data : undefined;
  if (reqData && Buffer.byteLength(reqData, 'utf8') > MAX_BODY_BYTES) {
    res.status(413).json({ ok: false, error: 'Request payload exceeds 1MB limit' });
    return;
  }

  const sanitizedHeaders: Record<string, string> = {};
  if (body?.headers && typeof body.headers === 'object') {
    for (const [key, val] of Object.entries(body.headers)) {
      const lower = key.toLowerCase().trim();
      if (!lower || BLOCKED_REQUEST_HEADERS.has(lower)) continue;
      if (typeof val === 'string') {
        sanitizedHeaders[key] = val.slice(0, 2048);
      }
    }
  }

  const timeoutMs = Math.min(15000, Math.max(1000, Number(body?.timeout) || 10000));
  const httpsOnly = body?.httpsOnly !== false;
  const responseType = body?.responseType || 'text';

  try {
    const { response, finalUrl } = await safeManualRedirectFetch(url, {
      method,
      headers: sanitizedHeaders,
      body: reqData,
      timeoutMs,
      httpsOnly,
    });

    const rawBytes = await readResponseWithCap(response, MAX_RESPONSE_BYTES);
    const contentType = response.headers.get('content-type') || 'text/plain; charset=utf-8';
    const responseHeaders = Array.from(response.headers.entries())
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n');

    const isBinary = responseType === 'arraybuffer' || responseType === 'blob';
    const responseText = isBinary ? '' : Buffer.from(rawBytes).toString('utf8');
    const base64 = isBinary ? Buffer.from(rawBytes).toString('base64') : undefined;

    res.json({
      ok: true,
      status: response.status,
      statusText: response.statusText,
      finalUrl,
      contentType,
      responseHeaders,
      responseText,
      base64,
      byteLength: rawBytes.byteLength,
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 422).json({
      ok: false,
      timeout: isAbort,
      error: isAbort
        ? `Request timed out after ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : 'Failed to execute GM_xmlhttpRequest',
    });
  }
});

/**
 * GET /api/userscripts/fetch-script?url=...&httpsOnly=true
 * Safely fetches a remote .user.js, @require JS, or @updateURL script.
 */
userscriptsRouter.get('/fetch-script', async (req, res) => {
  const targetUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const httpsOnly = req.query.httpsOnly !== 'false';
  if (!targetUrl) {
    res.status(400).json({ ok: false, error: 'Missing url parameter' });
    return;
  }

  try {
    const { response, finalUrl } = await safeManualRedirectFetch(targetUrl, {
      method: 'GET',
      timeoutMs: 10000,
      httpsOnly,
      headers: { Accept: 'application/javascript,text/javascript,text/plain,*/*;q=0.8' },
    });

    if (!response.ok) {
      res.status(response.status).json({
        ok: false,
        error: `Remote server returned HTTP ${response.status} ${response.statusText}`,
      });
      return;
    }

    const bytes = await readResponseWithCap(response, MAX_SCRIPT_BYTES);
    const contentType = response.headers.get('content-type') || 'text/plain';
    const text = Buffer.from(bytes).toString('utf8');

    res.json({
      ok: true,
      finalUrl,
      contentType,
      size: bytes.byteLength,
      source: text,
    });
  } catch (err) {
    res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch script URL',
    });
  }
});

/**
 * GET /api/userscripts/fetch-resource?url=...&httpsOnly=true
 * Safely fetches a @resource asset and returns a data URL.
 */
userscriptsRouter.get('/fetch-resource', async (req, res) => {
  const targetUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const httpsOnly = req.query.httpsOnly !== 'false';
  if (!targetUrl) {
    res.status(400).json({ ok: false, error: 'Missing url parameter' });
    return;
  }

  try {
    const { response, finalUrl } = await safeManualRedirectFetch(targetUrl, {
      method: 'GET',
      timeoutMs: 10000,
      httpsOnly,
    });

    if (!response.ok) {
      res.status(response.status).json({
        ok: false,
        error: `Remote server returned HTTP ${response.status}`,
      });
      return;
    }

    const bytes = await readResponseWithCap(response, MAX_RESOURCE_BYTES);
    const contentType = (response.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();
    const base64 = Buffer.from(bytes).toString('base64');

    res.json({
      ok: true,
      finalUrl,
      contentType,
      size: bytes.byteLength,
      dataUrl: `data:${contentType};base64,${base64}`,
    });
  } catch (err) {
    res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch @resource URL',
    });
  }
});
