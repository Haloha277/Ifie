import type { InternalRoute, SearchEngineId } from '../types/browser';

export const SEARCH_ENGINES: Record<
  SearchEngineId,
  { name: string; searchUrl: string; homeUrl: string; shortLabel: string }
> = {
  google: {
    name: 'Google',
    shortLabel: 'G',
    searchUrl: 'https://www.google.com/search?q=',
    homeUrl: 'https://www.google.com',
  },
  duckduckgo: {
    name: 'DuckDuckGo',
    shortLabel: 'DDG',
    searchUrl: 'https://duckduckgo.com/?q=',
    homeUrl: 'https://duckduckgo.com',
  },
  bing: {
    name: 'Bing',
    shortLabel: 'B',
    searchUrl: 'https://www.bing.com/search?q=',
    homeUrl: 'https://www.bing.com',
  },
  ecosia: {
    name: 'Ecosia',
    shortLabel: 'Eco',
    searchUrl: 'https://www.ecosia.org/search?q=',
    homeUrl: 'https://www.ecosia.org',
  },
  startpage: {
    name: 'Startpage',
    shortLabel: 'SP',
    searchUrl: 'https://www.startpage.com/do/search?q=',
    homeUrl: 'https://www.startpage.com',
  },
  qwant: {
    name: 'Qwant',
    shortLabel: 'Q',
    searchUrl: 'https://www.qwant.com/?q=',
    homeUrl: 'https://www.qwant.com',
  },
  wikipedia: {
    name: 'Wikipedia',
    shortLabel: 'W',
    searchUrl: 'https://en.wikipedia.org/wiki/Special:Search?search=',
    homeUrl: 'https://en.wikipedia.org',
  },
};

const INTERNAL_ROUTES = new Set<string>([
  'ifie://home',
  'ifie://bookmarks',
  'ifie://history',
  'ifie://downloads',
  'ifie://offline',
  'ifie://settings',
  'ifie://extensions',
  'ifie://userscripts',
  'ifie://automation',
  'ifie://vpn',
]);

export function isInternalUrl(url: string): url is InternalRoute {
  return INTERNAL_ROUTES.has(url.trim().toLowerCase());
}

export function getFaviconProxyUrl(rawUrl: string): string | undefined {
  if (!rawUrl || isInternalUrl(rawUrl)) return undefined;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (!host || !host.includes('.')) return undefined;
    return `/api/browser/favicon?domain=${encodeURIComponent(host)}`;
  } catch {
    return undefined;
  }
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function looksLikeUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (/^ifie:\/\//i.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  // Domain pattern like example.com, docs.python.org/3
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(trimmed)) return true;
  return false;
}

export function normalizeInputToUrl(
  rawInput: string,
  searchEngine: SearchEngineId,
  httpsFirst: boolean,
): { url: string; isSearch: boolean; query?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { url: 'ifie://home', isSearch: false };
  }

  const lower = trimmed.toLowerCase();
  if (isInternalUrl(lower)) {
    return { url: lower, isSearch: false };
  }

  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    // Reject dangerous URI schemes by converting to safe search query
    const engine = SEARCH_ENGINES[searchEngine] || SEARCH_ENGINES.google;
    return {
      url: `${engine.searchUrl}${encodeURIComponent(trimmed)}`,
      isSearch: true,
      query: trimmed,
    };
  }

  if (looksLikeUrl(trimmed)) {
    let candidate = trimmed;
    if (!/^https?:\/\//i.test(candidate)) {
      candidate = `${httpsFirst ? 'https' : 'http'}://${candidate}`;
    } else if (httpsFirst && /^http:\/\//i.test(candidate)) {
      candidate = `https://${candidate.slice(7)}`;
    }
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return { url: parsed.toString(), isSearch: false };
      }
    } catch {
      // Fallback to search below
    }
  }

  const engine = SEARCH_ENGINES[searchEngine] || SEARCH_ENGINES.google;
  return {
    url: `${engine.searchUrl}${encodeURIComponent(trimmed)}`,
    isSearch: true,
    query: trimmed,
  };
}

export function getDisplayHost(url: string): string {
  if (isInternalUrl(url)) {
    return url.replace('ifie://', 'IFIE · ');
  }
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function getInternalTitle(url: string): string {
  switch (url) {
    case 'ifie://home':
      return 'New Tab';
    case 'ifie://bookmarks':
      return 'Bookmarks';
    case 'ifie://history':
      return 'History';
    case 'ifie://downloads':
      return 'Downloads';
    case 'ifie://offline':
      return 'Offline Pages';
    case 'ifie://settings':
      return 'Settings';
    case 'ifie://extensions':
      return 'Extensions';
    case 'ifie://userscripts':
      return 'Userscripts';
    case 'ifie://automation':
      return 'Automation';
    case 'ifie://vpn':
      return 'IFIE VPN';
    default:
      return 'IFIE Browser';
  }
}
