import { Router } from 'express';
import { evaluateFramePolicy, extractPageContent } from '../services/pageExtractor.ts';
import { safeFetchExternal } from '../services/ssrfGuard.ts';
import { getVpnState, recordTunnelTraffic, stripTrackingParameters } from '../services/vpnService.ts';

export const browserRouter = Router();

const MAX_READER_BYTES = 2 * 1024 * 1024; // 2 MB cap

interface CachedFavicon {
  buffer: Buffer;
  contentType: string;
  cachedAt: number;
}

const faviconCache = new Map<string, CachedFavicon>();
const FAVICON_TTL_MS = 1000 * 60 * 60 * 6;

interface FeedArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  category: 'tech' | 'reference' | 'news';
  summary?: string;
  publishedAt: number;
}

let feedCache: { items: FeedArticle[]; fetchedAt: number } | null = null;
const FEED_TTL_MS = 1000 * 60 * 5;

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes))));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks).toString('utf8');
}

browserRouter.get('/favicon', async (req, res) => {
  const rawDomain = typeof req.query.domain === 'string' ? req.query.domain.trim().toLowerCase() : '';
  const cleanDomain = rawDomain.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];

  if (!cleanDomain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain)) {
    res.status(400).send('Invalid domain');
    return;
  }

  const cached = faviconCache.get(cleanDomain);
  if (cached && Date.now() - cached.cachedAt < FAVICON_TTL_MS) {
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Cache-Control', 'public, max-age=21600');
    res.send(cached.buffer);
    return;
  }

  const sources = [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${encodeURIComponent(cleanDomain)}.ico`,
  ];

  for (const src of sources) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const upstream = await fetch(src, { signal: controller.signal });
      clearTimeout(timer);
      if (!upstream.ok) continue;

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length < 64) continue;

      const contentType = upstream.headers.get('content-type') || 'image/png';
      if (faviconCache.size > 300) {
        const firstKey = faviconCache.keys().next().value;
        if (firstKey) faviconCache.delete(firstKey);
      }
      faviconCache.set(cleanDomain, { buffer: buf, contentType, cachedAt: Date.now() });

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=21600');
      res.send(buf);
      return;
    } catch {
      clearTimeout(timer);
    }
  }

  res.status(404).send('Favicon not available');
});

browserRouter.get('/feed', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : 'all';

  if (feedCache && Date.now() - feedCache.fetchedAt < FEED_TTL_MS) {
    const items =
      category === 'all'
        ? feedCache.items
        : feedCache.items.filter((it) => it.category === category);
    res.json({ ok: true, items });
    return;
  }

  const items: FeedArticle[] = [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const topIdsRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
      signal: controller.signal,
    });
    if (topIdsRes.ok) {
      const ids = ((await topIdsRes.json()) as number[]).slice(0, 8);
      const stories = await Promise.all(
        ids.map(async (id) => {
          try {
            const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
              signal: controller.signal,
            });
            return (await r.json()) as {
              id: number;
              title?: string;
              url?: string;
              time?: number;
              by?: string;
            };
          } catch {
            return null;
          }
        }),
      );

      for (const s of stories) {
        if (s && s.title && s.url && /^https?:\/\//i.test(s.url)) {
          let host = 'news.ycombinator.com';
          try {
            host = new URL(s.url).hostname.replace(/^www\./, '');
          } catch {
            // keep fallback
          }
          items.push({
            id: `hn-${s.id}`,
            title: s.title,
            url: s.url,
            source: host,
            category: 'tech',
            publishedAt: (s.time || Math.floor(Date.now() / 1000)) * 1000,
          });
        }
      }
    }
  } catch {
    // Graceful fallback if upstream unavailable
  } finally {
    clearTimeout(timer);
  }

  if (items.length === 0) {
    items.push(
      {
        id: 'ref-wiki',
        title: 'Web Browser Architecture & Security Models — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Web_browser',
        source: 'en.wikipedia.org',
        category: 'reference',
        summary: 'Overview of rendering engines, sandboxing, and modern browser standards.',
        publishedAt: Date.now(),
      },
      {
        id: 'ref-mdn',
        title: 'MDN Web Docs — Progressive Web Apps & Web APIs',
        url: 'https://developer.mozilla.org/en-US/docs/Web',
        source: 'developer.mozilla.org',
        category: 'tech',
        summary: 'Standards documentation for modern web applications and offline APIs.',
        publishedAt: Date.now(),
      },
      {
        id: 'ref-ietf',
        title: 'DNS Queries over HTTPS (DoH) — RFC 8484 Specification',
        url: 'https://datatracker.ietf.org/doc/html/rfc8484',
        source: 'datatracker.ietf.org',
        category: 'reference',
        summary: 'IETF standard for encrypted DNS resolution over HTTPS transport.',
        publishedAt: Date.now(),
      },
    );
  }

  feedCache = { items, fetchedAt: Date.now() };
  const filtered =
    category === 'all' ? items : items.filter((it) => it.category === category);
  res.json({ ok: true, items: filtered });
});

browserRouter.get('/inspect', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const desktopMode = req.query.desktop === '1';

  if (!rawUrl) {
    res.status(400).json({ ok: false, error: 'Missing url parameter' });
    return;
  }

  const vpnState = getVpnState();
  const targetUrl = vpnState.connected ? stripTrackingParameters(rawUrl).cleanUrl : rawUrl;
  const startedAt = Date.now();

  try {
    const userAgent = desktopMode
      ? 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
      : 'Mozilla/5.0 (Linux; Android 14; IFIE Browser) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

    const { response, finalUrl } = await safeFetchExternal(targetUrl, {
      method: 'GET',
      timeoutMs: 8000,
      userAgent,
    });

    const policy = evaluateFramePolicy(response.headers);
    const contentType = response.headers.get('content-type') || 'text/html';
    const rawText = await readLimitedText(response, 512 * 1024);
    recordTunnelTraffic(Buffer.byteLength(rawText, 'utf8'));

    const extracted = extractPageContent(rawText, finalUrl, response.headers);

    res.json({
      ok: true,
      url: finalUrl,
      status: response.status,
      latencyMs: Date.now() - startedAt,
      contentType,
      frameAllowed: policy.frameAllowed,
      frameBlockReason: policy.frameBlockReason,
      title: extracted.title,
      description: extracted.description,
      favicon: extracted.favicon,
      isHttps: finalUrl.startsWith('https://'),
      vpnProtected: vpnState.connected,
    });
  } catch (err) {
    res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to inspect target URL',
      latencyMs: Date.now() - startedAt,
    });
  }
});

browserRouter.post('/reader', async (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
  const desktopMode = Boolean(req.body?.desktop);

  if (!rawUrl) {
    res.status(400).json({ ok: false, error: 'URL is required' });
    return;
  }

  const vpnState = getVpnState();
  const targetUrl = vpnState.connected ? stripTrackingParameters(rawUrl).cleanUrl : rawUrl;

  try {
    const userAgent = desktopMode
      ? 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
      : 'Mozilla/5.0 (Linux; Android 14; IFIE Browser) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

    const { response, finalUrl } = await safeFetchExternal(targetUrl, {
      method: 'GET',
      timeoutMs: 10000,
      userAgent,
    });

    const rawText = await readLimitedText(response, MAX_READER_BYTES);
    recordTunnelTraffic(Buffer.byteLength(rawText, 'utf8'));

    const page = extractPageContent(rawText, finalUrl, response.headers);

    res.json({
      ok: true,
      status: response.status,
      page,
    });
  } catch (err) {
    res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to extract page content',
    });
  }
});
