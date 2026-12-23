import type { UserscriptRecord } from '../types/userscript';

function escapeRegexChar(str: string): string {
  return str.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function wildcardToRegexSource(pattern: string): string {
  return pattern.split('*').map(escapeRegexChar).join('.*');
}

/**
 * Matches Tampermonkey / Chrome @match pattern:
 * - Supports `*`, `http*://`, `*.domain.com`, and `/regex/`
 */
export function matchPattern(pattern: string, targetUrl: string): boolean {
  const trimmed = pattern.trim();
  if (!trimmed || !targetUrl) return false;

  if (trimmed === '<all_urls>' || trimmed === '*' || trimmed === '*://*/*') {
    return /^https?:\/\//i.test(targetUrl);
  }

  // Regex syntax: /pattern/flags
  if (trimmed.length >= 2 && trimmed.startsWith('/')) {
    const lastSlash = trimmed.lastIndexOf('/');
    if (lastSlash > 0) {
      const body = trimmed.slice(1, lastSlash);
      const flags = trimmed.slice(lastSlash + 1);
      try {
        const safeFlags = flags.replace(/[^gimsuy]/g, '');
        return new RegExp(body, safeFlags).test(targetUrl);
      } catch {
        return false;
      }
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return false;
  }

  // Structured @match format: scheme://host/path
  const structured = /^(\*|https?|http\*):\/\/([^/]+)(\/.*)?$/i.exec(trimmed);
  if (structured) {
    const rawScheme = structured[1].toLowerCase();
    const rawHost = structured[2].toLowerCase();
    const rawPath = structured[3] || '/*';

    const urlScheme = parsed.protocol.replace(':', '').toLowerCase();
    if (rawScheme === '*' || rawScheme === 'http*') {
      if (urlScheme !== 'http' && urlScheme !== 'https') return false;
    } else if (urlScheme !== rawScheme) {
      return false;
    }

    const urlHost = parsed.hostname.toLowerCase();
    if (rawHost === '*') {
      // Any host allowed
    } else if (rawHost.startsWith('*.')) {
      const baseDomain = rawHost.slice(2);
      if (urlHost !== baseDomain && !urlHost.endsWith(`.${baseDomain}`)) {
        return false;
      }
    } else if (rawHost.includes('*')) {
      const hostRx = new RegExp(`^${wildcardToRegexSource(rawHost)}$`, 'i');
      if (!hostRx.test(urlHost)) return false;
    } else if (urlHost !== rawHost) {
      return false;
    }

    const urlPathAndQuery = `${parsed.pathname}${parsed.search}`;
    const pathRx = new RegExp(`^${wildcardToRegexSource(rawPath)}$`);
    return pathRx.test(urlPathAndQuery) || pathRx.test(parsed.pathname);
  }

  // Fallback glob match (common in @include / @exclude)
  try {
    const globRx = new RegExp(`^${wildcardToRegexSource(trimmed)}$`, 'i');
    return globRx.test(targetUrl);
  } catch {
    return false;
  }
}

export function doesScriptMatchUrl(
  script: Pick<UserscriptRecord, 'metadata' | 'enabled'>,
  targetUrl: string,
  options?: { ignoreEnabled?: boolean; isFrame?: boolean },
): boolean {
  if (!options?.ignoreEnabled && !script.enabled) return false;
  if (!/^https?:\/\//i.test(targetUrl)) return false;
  if (options?.isFrame && script.metadata.noframes) return false;

  const { matches, includes, excludes } = script.metadata;

  // @exclude ALWAYS wins over @match / @include
  if (excludes.some((pat) => matchPattern(pat, targetUrl))) {
    return false;
  }

  if (matches.length === 0 && includes.length === 0) {
    return false;
  }

  if (matches.some((pat) => matchPattern(pat, targetUrl))) {
    return true;
  }

  return includes.some((pat) => matchPattern(pat, targetUrl));
}

export function extractSiteDomainsFromScript(script: UserscriptRecord): string[] {
  const domains = new Set<string>();
  const patterns = [...script.metadata.matches, ...script.metadata.includes];

  for (const pat of patterns) {
    const trimmed = pat.trim();
    if (!trimmed || trimmed === '<all_urls>' || trimmed === '*' || trimmed.startsWith('/')) {
      continue;
    }
    const m = /^(?:\*|https?|http\*):\/\/([^/]+)/i.exec(trimmed);
    if (!m) continue;
    let host = m[1].toLowerCase().replace(/^\*\./, '').replace(/:\d+$/, '');
    if (host.includes('*')) continue;
    if (host.includes('.')) {
      host = host.replace(/^www\./, '');
      domains.add(host);
    }
  }

  return Array.from(domains).slice(0, 4);
}
