import type {
  UserscriptGrant,
  UserscriptMeta,
  UserscriptResourceEntry,
  UserscriptRunAt,
  UserscriptValidationWarning,
} from '../types/userscript';

const VALID_RUN_AT = new Set<UserscriptRunAt>([
  'document-start',
  'document-end',
  'document-idle',
  'document-body',
]);

const VALID_GRANTS = new Set<UserscriptGrant>([
  'none',
  'GM_xmlhttpRequest',
  'GM_getValue',
  'GM_setValue',
  'GM_deleteValue',
  'GM_listValues',
  'GM_addStyle',
  'GM_log',
  'GM_notification',
  'GM_openInTab',
  'GM_getResourceURL',
  'unsafeWindow',
]);

export const DANGEROUS_GRANTS: UserscriptGrant[] = ['GM_xmlhttpRequest', 'unsafeWindow'];

const HEADER_REGEX = /\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==/i;

export function parseUserscriptMetadata(sourceCode: string): UserscriptMeta {
  const match = HEADER_REGEX.exec(sourceCode || '');
  const rawHeader = match ? match[0] : '';
  const body = match ? match[1] : '';

  const meta: UserscriptMeta = {
    name: 'Unnamed Userscript',
    namespace: 'https://ifie.local/userscripts',
    version: '1.0.0',
    description: '',
    author: 'Unknown',
    matches: [],
    includes: [],
    excludes: [],
    runAt: 'document-idle',
    grants: [],
    requires: [],
    resources: [],
    noframes: false,
    rawHeader,
  };

  if (!body) {
    return meta;
  }

  const lines = body.split(/\r?\n/);
  for (const rawLine of lines) {
    const lineMatch = /^\s*\/\/\s*@([a-zA-Z0-9_-]+)(?:\s+(.*))?$/.exec(rawLine);
    if (!lineMatch) continue;
    const key = lineMatch[1].toLowerCase();
    const value = (lineMatch[2] || '').trim();

    switch (key) {
      case 'name':
        if (value) meta.name = value;
        break;
      case 'namespace':
        if (value) meta.namespace = value;
        break;
      case 'version':
        if (value) meta.version = value;
        break;
      case 'description':
        meta.description = value;
        break;
      case 'author':
        if (value) meta.author = value;
        break;
      case 'match':
        if (value) meta.matches.push(value);
        break;
      case 'include':
        if (value) meta.includes.push(value);
        break;
      case 'exclude':
        if (value) meta.excludes.push(value);
        break;
      case 'run-at':
        if (VALID_RUN_AT.has(value as UserscriptRunAt)) {
          meta.runAt = value as UserscriptRunAt;
        }
        break;
      case 'grant':
        if (VALID_GRANTS.has(value as UserscriptGrant)) {
          const g = value as UserscriptGrant;
          if (!meta.grants.includes(g)) meta.grants.push(g);
        }
        break;
      case 'require':
        if (value) meta.requires.push(value);
        break;
      case 'resource': {
        const resParts = /^(\S+)\s+(.+)$/.exec(value);
        if (resParts) {
          const entry: UserscriptResourceEntry = {
            name: resParts[1].trim(),
            url: resParts[2].trim(),
          };
          meta.resources.push(entry);
        }
        break;
      }
      case 'noframes':
        meta.noframes = true;
        break;
      case 'icon':
      case 'iconurl':
        if (value && /^https?:\/\//i.test(value)) meta.icon = value;
        break;
      case 'homepage':
      case 'homepageurl':
        if (value && /^https?:\/\//i.test(value)) meta.homepage = value;
        break;
      case 'downloadurl':
        if (value && /^https?:\/\//i.test(value)) meta.downloadURL = value;
        break;
      case 'updateurl':
        if (value && /^https?:\/\//i.test(value)) meta.updateURL = value;
        break;
      default:
        break;
    }
  }

  // Tampermonkey semantics: if @grant is omitted, default to 'none'
  if (meta.grants.length === 0) {
    meta.grants = ['none'];
  } else if (meta.grants.includes('none') && meta.grants.length > 1) {
    meta.grants = meta.grants.filter((g) => g !== 'none');
  }

  return meta;
}

export function validateUserscriptMetadata(
  sourceCode: string,
  meta: UserscriptMeta,
): UserscriptValidationWarning[] {
  const warnings: UserscriptValidationWarning[] = [];

  if (!HEADER_REGEX.test(sourceCode || '')) {
    warnings.push({
      level: 'warning',
      code: 'MISSING_HEADER',
      message:
        'Blok metadata // ==UserScript== ... // ==/UserScript== tidak ditemukan. Script tetap dapat disimpan tetapi menggunakan default.',
    });
  }

  if (meta.matches.length === 0 && meta.includes.length === 0) {
    warnings.push({
      level: 'warning',
      code: 'EMPTY_MATCH',
      message:
        'Tidak ada @match atau @include. Script tidak akan otomatis diinjeksi ke halaman mana pun sampai pola URL ditambahkan.',
    });
  }

  if (meta.grants.includes('unsafeWindow')) {
    warnings.push({
      level: 'danger',
      code: 'GRANT_UNSAFE_WINDOW',
      message:
        '@grant unsafeWindow memberi akses penuh ke window asli halaman (melewati sandbox isolasi). Pastikan Anda mempercayai sumber script ini.',
    });
  }

  if (meta.grants.includes('GM_xmlhttpRequest')) {
    warnings.push({
      level: 'danger',
      code: 'GRANT_XHR',
      message:
        '@grant GM_xmlhttpRequest mengizinkan request jaringan lintas domain (bypass CORS melalui native HTTP/proxy). Periksa URL tujuan sebelum mengaktifkan.',
    });
  }

  const httpUrls = [
    ...meta.requires.filter((u) => /^http:\/\//i.test(u)),
    ...meta.resources.map((r) => r.url).filter((u) => /^http:\/\//i.test(u)),
    ...(meta.downloadURL && /^http:\/\//i.test(meta.downloadURL) ? [meta.downloadURL] : []),
    ...(meta.updateURL && /^http:\/\//i.test(meta.updateURL) ? [meta.updateURL] : []),
  ];

  if (httpUrls.length > 0) {
    warnings.push({
      level: 'warning',
      code: 'INSECURE_HTTP',
      message: `Terdapat ${httpUrls.length} URL eksternal menggunakan HTTP tidak terenkripsi. Mode HTTPS wajib akan memblokir fetch ini kecuali diubah.`,
    });
  }

  if (meta.name === 'Unnamed Userscript') {
    warnings.push({
      level: 'info',
      code: 'DEFAULT_NAME',
      message: 'Pertimbangkan menambahkan @name agar script mudah dikenali di dashboard.',
    });
  }

  return warnings;
}

export function compareSemver(localVer: string, remoteVer: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split(/[^0-9]+/)
      .filter(Boolean)
      .map((n) => parseInt(n, 10) || 0);

  const a = parse(localVer);
  const b = parse(remoteVer);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av !== bv) return bv > av ? 1 : -1;
  }
  return 0;
}

export function hasDangerousGrants(meta: UserscriptMeta): boolean {
  return meta.grants.some((g) => DANGEROUS_GRANTS.includes(g));
}

export function createDefaultUserscriptSource(name = 'New Userscript'): string {
  return `// ==UserScript==
// @name         ${name}
// @namespace    https://ifie.local/userscripts
// @version      1.0.0
// @description  Contoh userscript baru untuk browser IFIE.
// @author       You
// @match        https://example.com/*
// @run-at       document-idle
// @grant        GM_log
// ==/UserScript==

(function () {
  'use strict';

  GM_log('Hello from IFIE Userscript on ' + location.href);
})();
`;
}
