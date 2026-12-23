import type {
  UserscriptCachedResource,
  UserscriptLogEntry,
  UserscriptRecord,
  UserscriptSettings,
} from '../types/userscript';
import { readLocalJson, writeLocalJson } from '../utils/storage';

export const USERSCRIPT_STORAGE_KEYS = {
  scripts: 'ifie.userscripts.v1',
  settings: 'ifie.userscripts.settings.v1',
  logs: 'ifie.userscripts.logs.v1',
  gmPrefix: 'ifie.userscript.gm.',
  cache: 'ifie.userscripts.cache.v1',
};

export const DEFAULT_USERSCRIPT_SETTINGS: UserscriptSettings = {
  globalEnabled: true,
  enableInjection: true,
  enforceHttpsOnly: true,
  routeConsoleToGmLog: true,
  showSandboxedScripts: true,
  enableDebugging: false,
  updateCheckInterval: 'manual',
  tabSize: 2,
  language: 'id',
};

export function loadUserscripts(): UserscriptRecord[] {
  return readLocalJson<UserscriptRecord[]>(USERSCRIPT_STORAGE_KEYS.scripts, []);
}

export function saveUserscripts(scripts: UserscriptRecord[]): void {
  writeLocalJson(USERSCRIPT_STORAGE_KEYS.scripts, scripts);
}

export function loadUserscriptSettings(): UserscriptSettings {
  return {
    ...DEFAULT_USERSCRIPT_SETTINGS,
    ...readLocalJson<Partial<UserscriptSettings>>(USERSCRIPT_STORAGE_KEYS.settings, {}),
  };
}

export function saveUserscriptSettings(settings: UserscriptSettings): void {
  writeLocalJson(USERSCRIPT_STORAGE_KEYS.settings, settings);
}

export function loadUserscriptLogs(): UserscriptLogEntry[] {
  return readLocalJson<UserscriptLogEntry[]>(USERSCRIPT_STORAGE_KEYS.logs, []);
}

export function saveUserscriptLogs(logs: UserscriptLogEntry[]): void {
  writeLocalJson(USERSCRIPT_STORAGE_KEYS.logs, logs.slice(0, 200));
}

export function loadResourceCache(): Record<string, UserscriptCachedResource> {
  return readLocalJson<Record<string, UserscriptCachedResource>>(USERSCRIPT_STORAGE_KEYS.cache, {});
}

export function saveResourceCache(cache: Record<string, UserscriptCachedResource>): void {
  writeLocalJson(USERSCRIPT_STORAGE_KEYS.cache, cache);
}

// Per-script GM_* value storage (namespaced by script ID)
export function getGmStorageMap(scriptId: string): Record<string, unknown> {
  return readLocalJson<Record<string, unknown>>(`${USERSCRIPT_STORAGE_KEYS.gmPrefix}${scriptId}`, {});
}

export function saveGmStorageMap(scriptId: string, map: Record<string, unknown>): void {
  writeLocalJson(`${USERSCRIPT_STORAGE_KEYS.gmPrefix}${scriptId}`, map);
}

export function gmGetValue(scriptId: string, key: string, defaultValue?: unknown): unknown {
  const map = getGmStorageMap(scriptId);
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : defaultValue;
}

export function gmSetValue(scriptId: string, key: string, value: unknown): void {
  const map = getGmStorageMap(scriptId);
  map[key] = value;
  saveGmStorageMap(scriptId, map);
}

export function gmDeleteValue(scriptId: string, key: string): void {
  const map = getGmStorageMap(scriptId);
  delete map[key];
  saveGmStorageMap(scriptId, map);
}

export function gmListValues(scriptId: string): string[] {
  return Object.keys(getGmStorageMap(scriptId));
}

export function clearGmStorage(scriptId: string): void {
  try {
    window.localStorage.removeItem(`${USERSCRIPT_STORAGE_KEYS.gmPrefix}${scriptId}`);
  } catch {
    // Ignore storage error
  }
}
