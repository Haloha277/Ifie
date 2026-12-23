import { create } from 'zustand';
import type {
  UserscriptCachedResource,
  UserscriptLogEntry,
  UserscriptMeta,
  UserscriptRecord,
  UserscriptSettings,
  UserscriptSourceOrigin,
  UserscriptUpdateInfo,
} from '../types/userscript';
import {
  fetchRemoteScript,
  runUserscriptInWebSandbox,
  type RunScriptResult,
} from '../services/userscriptEngine';
import { doesScriptMatchUrl } from '../services/userscriptMatcher';
import {
  deleteNativeUserscript,
  isAndroidNativeUserscripts,
  saveNativeUserscript,
  setNativeUserscriptEnabled,
  setNativeUserscriptSettings,
  syncNativeUserscripts,
} from '../services/nativeUserscriptBridge';
import {
  compareSemver,
  createDefaultUserscriptSource,
  parseUserscriptMetadata,
} from '../services/userscriptParser';
import {
  clearGmStorage,
  loadResourceCache,
  loadUserscriptLogs,
  loadUserscripts,
  loadUserscriptSettings,
  saveResourceCache,
  saveUserscriptLogs,
  saveUserscripts,
  saveUserscriptSettings,
} from '../services/userscriptStorage';

function buildSeedScripts(): UserscriptRecord[] {
  const now = Date.now();
  const seeds: Array<{
    id: string;
    enabled: boolean;
    sourceCode: string;
    offsetDays: number;
  }> = [
    {
      id: 'seed-wiki-focus',
      enabled: true,
      offsetDays: 2,
      sourceCode: `// ==UserScript==
// @name         Wikipedia Focus Typography
// @namespace    https://ifie.local/scripts
// @version      1.2.0
// @description  Meningkatkan keterbacaan artikel Wikipedia dengan lebar kolom nyaman dan tinggi baris rapi.
// @author       IFIE Core
// @match        https://en.wikipedia.org/wiki/*
// @match        https://id.wikipedia.org/wiki/*
// @homepage     https://en.wikipedia.org
// @run-at       document-end
// @grant        GM_addStyle
// @grant        GM_log
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(function () {
  'use strict';
  const count = Number(GM_getValue('apply_count', 0)) + 1;
  GM_setValue('apply_count', count);
  GM_addStyle(\`
    .mw-body-content {
      max-width: 72ch;
      line-height: 1.72;
      font-size: 16px;
    }
  \`);
  GM_log('Focus Typography aktif (#', count, ') ·', GM_info.script.version);
})();
`,
    },
    {
      id: 'seed-github-inspector',
      enabled: false,
      offsetDays: 4,
      sourceCode: `// ==UserScript==
// @name         GitHub Public Repo Check
// @namespace    https://ifie.local/scripts
// @version      1.0.3
// @description  Contoh GM_xmlhttpRequest lintas origin untuk mengambil ringkasan repositori publik GitHub tanpa error CORS.
// @author       IFIE Core
// @match        https://github.com/*/*
// @homepage     https://github.com
// @run-at       document-idle
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_log
// @grant        GM_notification
// ==/UserScript==

(function () {
  'use strict';
  GM_xmlhttpRequest({
    method: 'GET',
    url: 'https://api.github.com/repos/torvalds/linux',
    responseType: 'json',
    timeout: 8000,
    onload: function (res) {
      if (res.status === 200 && res.response) {
        const info = res.response;
        GM_log('Repo:', info.full_name, '| Stars:', info.stargazers_count, '| Forks:', info.forks_count);
        GM_notification({
          title: 'GitHub Repo Check',
          text: info.full_name + ' · ' + info.stargazers_count + ' stars',
        });
      } else {
        GM_log('HTTP', res.status, res.statusText);
      }
    },
    onerror: function (err) {
      GM_log('Gagal mengambil API GitHub:', err.error);
    },
  });
})();
`,
    },
    {
      id: 'seed-mdn-clean',
      enabled: true,
      offsetDays: 6,
      sourceCode: `// ==UserScript==
// @name         MDN Compact Reader Hint
// @namespace    https://ifie.local/scripts
// @version      1.0.1
// @description  Contoh script @grant none (berjalan di konteks halaman langsung seperti Tampermonkey).
// @author       IFIE Core
// @match        https://developer.mozilla.org/*
// @homepage     https://developer.mozilla.org
// @run-at       document-end
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  console.log('[IFIE Userscript] @grant none aktif di kontek halaman.');
})();
`,
    },
    {
      id: 'seed-chess-notes',
      enabled: false,
      offsetDays: 9,
      sourceCode: `// ==UserScript==
// @name         Chess Session Study Log
// @namespace    https://ifie.local/scripts
// @version      1.0.0
// @description  Template penyimpanan catatan sesi latihan catur pribadi (menggunakan GM_getValue/GM_setValue per-script).
// @author       IFIE Core
// @match        https://www.chess.com/*
// @exclude      https://www.chess.com/login*
// @homepage     https://www.chess.com
// @run-at       document-idle
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_addStyle
// @grant        GM_log
// ==/UserScript==

(function () {
  'use strict';
  const sessions = GM_getValue('sessions', []);
  sessions.push({ at: new Date().toISOString(), note: 'Sesi latihan tercatat' });
  GM_setValue('sessions', sessions.slice(-20));
  GM_log('Total sesi tercatat:', sessions.length, '| Keys:', GM_listValues().join(', '));
})();
`,
    },
  ];

  return seeds.map((s) => {
    const metadata = parseUserscriptMetadata(s.sourceCode);
    const ts = now - s.offsetDays * 86400000;
    return {
      id: s.id,
      name: metadata.name,
      namespace: metadata.namespace,
      version: metadata.version,
      enabled: s.enabled,
      metadata,
      sourceCode: s.sourceCode,
      createdAt: ts,
      updatedAt: ts,
      lastRunAt: null,
      runCount: 0,
      sourceOrigin: 'bundled',
    };
  });
}

export type UserscriptActiveTab =
  | 'installed'
  | 'editor'
  | 'logs'
  | 'settings'
  | 'about';

export interface PendingImportReview {
  sourceCode: string;
  metadata: UserscriptMeta;
  origin: UserscriptSourceOrigin;
  sourceUrl?: string;
}

interface UserscriptStoreState {
  scripts: UserscriptRecord[];
  settings: UserscriptSettings;
  logs: UserscriptLogEntry[];
  resourceCache: Record<string, UserscriptCachedResource>;
  activeTab: UserscriptActiveTab;
  editingScriptId: string | null;
  editorDraft: string;
  popupOpen: boolean;
  importModalOpen: boolean;
  pendingImport: PendingImportReview | null;
  updateModalOpen: boolean;
  updateChecking: boolean;
  updateResults: UserscriptUpdateInfo[];
  lastRunResult: { scriptId: string; result: RunScriptResult } | null;

  // Actions
  setActiveTab: (tab: UserscriptActiveTab) => void;
  setPopupOpen: (open: boolean) => void;
  setImportModalOpen: (open: boolean) => void;
  setUpdateModalOpen: (open: boolean) => void;
  openNewScriptEditor: () => void;
  openEditScript: (scriptId: string) => void;
  setEditorDraft: (source: string) => void;
  saveEditorDraft: () => { ok: boolean; scriptId?: string; message: string };
  addScript: (params: {
    sourceCode: string;
    origin: UserscriptSourceOrigin;
    enabled?: boolean;
  }) => UserscriptRecord;
  updateScript: (id: string, sourceCode: string, origin?: UserscriptSourceOrigin) => void;
  toggleScript: (id: string) => void;
  deleteScript: (id: string) => void;
  duplicateScript: (id: string) => void;
  toggleGlobalEnabled: () => void;
  updateSettings: (patch: Partial<UserscriptSettings>) => void;
  resetSettings: () => void;
  stageImportFromText: (sourceCode: string, origin: UserscriptSourceOrigin, sourceUrl?: string) => void;
  stageImportFromUrl: (url: string) => Promise<void>;
  confirmPendingImport: (enableImmediately: boolean) => UserscriptRecord | null;
  cancelPendingImport: () => void;
  appendLog: (entry: Omit<UserscriptLogEntry, 'id' | 'timestamp'>) => void;
  clearLogs: () => void;
  runScriptNow: (
    scriptId: string,
    targetUrl: string,
    callbacks: {
      onOpenTab: (url: string, active?: boolean) => void;
      onNotify: (title: string, text: string) => void;
    },
  ) => Promise<RunScriptResult | null>;
  checkForUpdates: (singleScriptId?: string) => Promise<UserscriptUpdateInfo[]>;
  applyUpdate: (info: UserscriptUpdateInfo) => void;
  getMatchingScripts: (url: string) => UserscriptRecord[];
  exportAllJson: () => string;
  importFromJsonBundle: (jsonText: string) => { imported: number; error?: string };
}

const storedScripts = loadUserscripts();
const initialScripts = storedScripts.length > 0 ? storedScripts : buildSeedScripts();
if (storedScripts.length === 0) {
  saveUserscripts(initialScripts);
}

export const useUserscriptStore = create<UserscriptStoreState>((set, get) => ({
  scripts: initialScripts,
  settings: loadUserscriptSettings(),
  logs: loadUserscriptLogs(),
  resourceCache: loadResourceCache(),
  activeTab: 'installed',
  editingScriptId: null,
  editorDraft: createDefaultUserscriptSource(),
  popupOpen: false,
  importModalOpen: false,
  pendingImport: null,
  updateModalOpen: false,
  updateChecking: false,
  updateResults: [],
  lastRunResult: null,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setPopupOpen: (open) => set({ popupOpen: open }),
  setImportModalOpen: (open) => set({ importModalOpen: open }),
  setUpdateModalOpen: (open) => set({ updateModalOpen: open }),

  openNewScriptEditor: () =>
    set({
      editingScriptId: null,
      editorDraft: createDefaultUserscriptSource(),
      activeTab: 'editor',
      popupOpen: false,
    }),

  openEditScript: (scriptId) => {
    const found = get().scripts.find((s) => s.id === scriptId);
    if (!found) return;
    set({
      editingScriptId: found.id,
      editorDraft: found.sourceCode,
      activeTab: 'editor',
      popupOpen: false,
    });
  },

  setEditorDraft: (source) => set({ editorDraft: source }),

  saveEditorDraft: () => {
    const { editingScriptId, editorDraft } = get();
    if (!editorDraft.trim()) {
      return { ok: false, message: 'Kode userscript tidak boleh kosong.' };
    }
    if (editingScriptId) {
      get().updateScript(editingScriptId, editorDraft, 'manual');
      return { ok: true, scriptId: editingScriptId, message: 'Perubahan userscript disimpan.' };
    }
    const created = get().addScript({ sourceCode: editorDraft, origin: 'manual', enabled: true });
    set({ editingScriptId: created.id });
    return { ok: true, scriptId: created.id, message: `Script "${created.name}" berhasil disimpan.` };
  },

  addScript: ({ sourceCode, origin, enabled = false }) => {
    const meta = parseUserscriptMetadata(sourceCode);
    const now = Date.now();
    const record: UserscriptRecord = {
      id: crypto.randomUUID(),
      name: meta.name,
      namespace: meta.namespace,
      version: meta.version,
      enabled,
      metadata: meta,
      sourceCode,
      createdAt: now,
      updatedAt: now,
      lastRunAt: null,
      runCount: 0,
      sourceOrigin: origin,
    };
    set((s) => {
      const next = [record, ...s.scripts];
      saveUserscripts(next);
      return { scripts: next };
    });
    void saveNativeUserscript(record).catch(() => undefined);
    return record;
  },

  updateScript: (id, sourceCode, origin) => {
    const meta = parseUserscriptMetadata(sourceCode);
    set((s) => {
      const next = s.scripts.map((sc) =>
        sc.id === id
          ? {
              ...sc,
              name: meta.name,
              namespace: meta.namespace,
              version: meta.version,
              metadata: meta,
              sourceCode,
              updatedAt: Date.now(),
              sourceOrigin: origin || sc.sourceOrigin,
              lastError: undefined,
            }
          : sc,
      );
      saveUserscripts(next);
      return { scripts: next };
    });
    const updated = get().scripts.find((sc) => sc.id === id);
    if (updated) void saveNativeUserscript(updated).catch(() => undefined);
  },

  toggleScript: (id) => {
    set((s) => {
      const next = s.scripts.map((sc) => (sc.id === id ? { ...sc, enabled: !sc.enabled } : sc));
      saveUserscripts(next);
      return { scripts: next };
    });
    const updated = get().scripts.find((sc) => sc.id === id);
    if (updated) void setNativeUserscriptEnabled(id, updated.enabled).catch(() => undefined);
  },

  deleteScript: (id) => {
    clearGmStorage(id);
    void deleteNativeUserscript(id).catch(() => undefined);
    set((s) => {
      const next = s.scripts.filter((sc) => sc.id !== id);
      saveUserscripts(next);
      return {
        scripts: next,
        editingScriptId: s.editingScriptId === id ? null : s.editingScriptId,
      };
    });
  },

  duplicateScript: (id) => {
    const src = get().scripts.find((s) => s.id === id);
    if (!src) return;
    const patched = src.sourceCode.replace(
      /(\/\/\s*@name\s+)(.+)/i,
      `$1$2 (Copy)`,
    );
    get().addScript({ sourceCode: patched, origin: 'manual', enabled: false });
  },

  toggleGlobalEnabled: () => {
    const current = get().settings.globalEnabled;
    get().updateSettings({ globalEnabled: !current });
  },

  updateSettings: (patch) => {
    set((s) => {
      const next = { ...s.settings, ...patch };
      saveUserscriptSettings(next);
      return { settings: next };
    });
    void setNativeUserscriptSettings(get().settings).catch(() => undefined);
  },

  resetSettings: () => {
    const defaults: UserscriptSettings = {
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
    saveUserscriptSettings(defaults);
    set({ settings: defaults });
    void setNativeUserscriptSettings(defaults).catch(() => undefined);
  },

  stageImportFromText: (sourceCode, origin, sourceUrl) => {
    const metadata = parseUserscriptMetadata(sourceCode);
    set({
      pendingImport: {
        sourceCode,
        metadata,
        origin,
        sourceUrl,
      },
      importModalOpen: true,
    });
  },

  stageImportFromUrl: async (url) => {
    const { enforceHttpsOnly } = get().settings;
    const fetched = await fetchRemoteScript(url.trim(), enforceHttpsOnly);
    const metadata = parseUserscriptMetadata(fetched.source);
    set({
      pendingImport: {
        sourceCode: fetched.source,
        metadata,
        origin: 'imported',
        sourceUrl: fetched.finalUrl,
      },
      importModalOpen: true,
    });
  },

  confirmPendingImport: (enableImmediately) => {
    const pending = get().pendingImport;
    if (!pending) return null;
    const created = get().addScript({
      sourceCode: pending.sourceCode,
      origin: pending.origin,
      enabled: enableImmediately,
    });
    set({ pendingImport: null, importModalOpen: false });
    return created;
  },

  cancelPendingImport: () => set({ pendingImport: null }),

  appendLog: (entry) => {
    const item: UserscriptLogEntry = {
      ...entry,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    };
    set((s) => {
      const next = [item, ...s.logs].slice(0, 200);
      saveUserscriptLogs(next);
      return { logs: next };
    });
  },

  clearLogs: () => {
    saveUserscriptLogs([]);
    set({ logs: [] });
  },

  runScriptNow: async (scriptId, targetUrl, callbacks) => {
    const s = get();
    const script = s.scripts.find((sc) => sc.id === scriptId);
    if (!script) return null;

    const result = await runUserscriptInWebSandbox({
      script,
      settings: s.settings,
      targetUrl,
      resourceCache: s.resourceCache,
      onOpenTab: callbacks.onOpenTab,
      onNotify: callbacks.onNotify,
    });

    for (const entry of result.logs) {
      get().appendLog({
        scriptId: script.id,
        scriptName: script.name,
        level: entry.level,
        message: entry.message,
        url: targetUrl,
      });
    }

    set((st) => {
      const nextScripts = st.scripts.map((sc) =>
        sc.id === script.id
          ? {
              ...sc,
              runCount: sc.runCount + 1,
              lastRunAt: Date.now(),
              lastError: result.ok ? undefined : result.error,
            }
          : sc,
      );
      saveUserscripts(nextScripts);
      return {
        scripts: nextScripts,
        lastRunResult: { scriptId: script.id, result },
      };
    });

    // Save cache updates if any
    saveResourceCache(get().resourceCache);
    return result;
  },

  checkForUpdates: async (singleScriptId) => {
    const { scripts, settings } = get();
    const candidates = scripts.filter((sc) => {
      if (singleScriptId && sc.id !== singleScriptId) return false;
      return Boolean(sc.metadata.updateURL || sc.metadata.downloadURL);
    });

    set({ updateChecking: true, updateModalOpen: true });

    const results: UserscriptUpdateInfo[] = [];
    for (const sc of candidates) {
      const url = sc.metadata.updateURL || sc.metadata.downloadURL!;
      try {
        const fetched = await fetchRemoteScript(url, settings.enforceHttpsOnly);
        const meta = parseUserscriptMetadata(fetched.source);
        const cmp = compareSemver(sc.version, meta.version);
        results.push({
          scriptId: sc.id,
          scriptName: sc.name,
          currentVersion: sc.version,
          remoteVersion: meta.version,
          updateUrl: fetched.finalUrl,
          sourceCode: fetched.source,
          metadata: meta,
          hasUpdate: cmp > 0,
        });
      } catch (err) {
        results.push({
          scriptId: sc.id,
          scriptName: sc.name,
          currentVersion: sc.version,
          remoteVersion: sc.version,
          updateUrl: url,
          sourceCode: '',
          metadata: sc.metadata,
          hasUpdate: false,
          error: err instanceof Error ? err.message : 'Network error',
        });
      }
    }

    set({ updateChecking: false, updateResults: results });
    return results;
  },

  applyUpdate: (info) => {
    if (!info.sourceCode) return;
    get().updateScript(info.scriptId, info.sourceCode, 'updated_from_url');
    set((s) => ({
      updateResults: s.updateResults.map((r) =>
        r.scriptId === info.scriptId
          ? { ...r, currentVersion: info.remoteVersion, hasUpdate: false }
          : r,
      ),
    }));
  },

  getMatchingScripts: (url) => {
    const { scripts, settings } = get();
    if (!settings.globalEnabled || !settings.enableInjection) return [];
    return scripts.filter((sc) => doesScriptMatchUrl(sc, url));
  },

  exportAllJson: () => {
    const payload = {
      format: 'ifie-userscripts-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      scripts: get().scripts,
    };
    return JSON.stringify(payload, null, 2);
  },

  importFromJsonBundle: (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText) as { scripts?: UserscriptRecord[] };
      if (!Array.isArray(parsed?.scripts)) {
        return { imported: 0, error: 'Format backup JSON tidak valid.' };
      }
      let count = 0;
      for (const item of parsed.scripts) {
        if (typeof item?.sourceCode === 'string' && item.sourceCode.trim()) {
          get().addScript({
            sourceCode: item.sourceCode,
            origin: 'imported',
            enabled: false, // Always require explicit user enable after import
          });
          count++;
        }
      }
      return { imported: count };
    } catch {
      return { imported: 0, error: 'Gagal membaca file JSON.' };
    }
  },
}));

if (isAndroidNativeUserscripts()) {
  void syncNativeUserscripts(useUserscriptStore.getState().scripts)
    .then((nativeScripts) => {
      void setNativeUserscriptSettings(useUserscriptStore.getState().settings).catch(() => undefined);
      if (nativeScripts) {
        saveUserscripts(nativeScripts);
        useUserscriptStore.setState({ scripts: nativeScripts });
      }
    })
    .catch(() => undefined);
}
