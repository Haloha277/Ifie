import {
  Bell,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  Edit3,
  ExternalLink,
  FilePlus2,
  Globe,
  Home,
  Info,
  Lock,
  Paintbrush,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { extractSiteDomainsFromScript } from '../../services/userscriptMatcher';
import {
  hasDangerousGrants,
  validateUserscriptMetadata,
} from '../../services/userscriptParser';
import {
  getGmStorageMap,
  gmDeleteValue,
  gmSetValue,
} from '../../services/userscriptStorage';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { useUserscriptStore } from '../../stores/useUserscriptStore';
import type { UserscriptRecord } from '../../types/userscript';
import { IfieLogo } from '../icons/IfieLogo';
import { SiteFavicon } from '../icons/SiteFavicon';
import { ImportUserscriptModal } from './ImportUserscriptModal';
import { JsCodeEditor } from './JsCodeEditor';

function formatRelativeTime(ts: number | null): string {
  if (!ts) return 'Belum pernah';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  return `${Math.floor(diffSec / 86400)} hari lalu`;
}

export function UserscriptsPanel() {
  const scripts = useUserscriptStore((s) => s.scripts);
  const settings = useUserscriptStore((s) => s.settings);
  const logs = useUserscriptStore((s) => s.logs);
  const activeTab = useUserscriptStore((s) => s.activeTab);
  const editingScriptId = useUserscriptStore((s) => s.editingScriptId);
  const editorDraft = useUserscriptStore((s) => s.editorDraft);
  const updateModalOpen = useUserscriptStore((s) => s.updateModalOpen);
  const updateChecking = useUserscriptStore((s) => s.updateChecking);
  const updateResults = useUserscriptStore((s) => s.updateResults);
  const lastRunResult = useUserscriptStore((s) => s.lastRunResult);

  const setActiveTab = useUserscriptStore((s) => s.setActiveTab);
  const setImportModalOpen = useUserscriptStore((s) => s.setImportModalOpen);
  const setUpdateModalOpen = useUserscriptStore((s) => s.setUpdateModalOpen);
  const openNewScriptEditor = useUserscriptStore((s) => s.openNewScriptEditor);
  const openEditScript = useUserscriptStore((s) => s.openEditScript);
  const setEditorDraft = useUserscriptStore((s) => s.setEditorDraft);
  const saveEditorDraft = useUserscriptStore((s) => s.saveEditorDraft);
  const toggleScript = useUserscriptStore((s) => s.toggleScript);
  const deleteScript = useUserscriptStore((s) => s.deleteScript);
  const duplicateScript = useUserscriptStore((s) => s.duplicateScript);
  const toggleGlobalEnabled = useUserscriptStore((s) => s.toggleGlobalEnabled);
  const updateSettings = useUserscriptStore((s) => s.updateSettings);
  const resetSettings = useUserscriptStore((s) => s.resetSettings);
  const clearLogs = useUserscriptStore((s) => s.clearLogs);
  const runScriptNow = useUserscriptStore((s) => s.runScriptNow);
  const checkForUpdates = useUserscriptStore((s) => s.checkForUpdates);
  const applyUpdate = useUserscriptStore((s) => s.applyUpdate);
  const exportAllJson = useUserscriptStore((s) => s.exportAllJson);

  const showToast = useBrowserStore((s) => s.showToast);
  const createTab = useBrowserStore((s) => s.createTab);
  const saveGeneratedFileDownload = useBrowserStore((s) => s.saveGeneratedFileDownload);
  const navigateTo = useBrowserStore((s) => s.navigateTo);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'updated' | 'runs'>('updated');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] = useState<
    'general' | 'permissions' | 'updates' | 'privacy' | 'android'
  >('general');
  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'error' | 'warn' | 'log'>('all');
  const [runningId, setRunningId] = useState<string | null>(null);
  const [gmRefreshKey, setGmRefreshKey] = useState(0);
  const [newGmKey, setNewGmKey] = useState('');
  const [newGmVal, setNewGmVal] = useState('');

  const filteredScripts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scripts
      .filter((sc) => {
        if (filter === 'enabled' && !sc.enabled) return false;
        if (filter === 'disabled' && sc.enabled) return false;
        if (!q) return true;
        return (
          sc.name.toLowerCase().includes(q) ||
          sc.metadata.description.toLowerCase().includes(q) ||
          sc.metadata.matches.some((m) => m.toLowerCase().includes(q)) ||
          sc.metadata.author.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'runs') return b.runCount - a.runCount;
        return b.updatedAt - a.updatedAt;
      });
  }, [scripts, query, filter, sortBy]);

  const selectedScript = useMemo(
    () => scripts.find((s) => s.id === selectedId) || null,
    [scripts, selectedId],
  );

  const selectedGmValues = useMemo(() => {
    if (!selectedScript) return {};
    void gmRefreshKey;
    return getGmStorageMap(selectedScript.id);
  }, [selectedScript, gmRefreshKey]);

  const filteredLogs = useMemo(() => {
    if (logLevelFilter === 'all') return logs;
    return logs.filter((l) => l.level === logLevelFilter);
  }, [logs, logLevelFilter]);

  const handleRunScript = async (script: UserscriptRecord) => {
    setRunningId(script.id);
    setSelectedId(script.id);
    try {
      const targetUrl =
        script.metadata.homepage ||
        extractSiteDomainsFromScript(script).map((d) => `https://${d}`)[0] ||
        'https://example.com';

      const res = await runScriptNow(script.id, targetUrl, {
        onOpenTab: (url, active) => createTab({ url, background: active === false }),
        onNotify: (title, text) => showToast(`${title}: ${text}`),
      });
      setGmRefreshKey((k) => k + 1);
      if (res?.ok) {
        showToast(`"${script.name}" selesai dijalankan (${res.durationMs}ms)`);
      } else {
        showToast(`Error pada "${script.name}": ${res?.error || 'Gagal eksekusi'}`);
      }
    } finally {
      setRunningId(null);
    }
  };

  const handleExportAll = () => {
    const content = exportAllJson();
    saveGeneratedFileDownload(
      `ifie-userscripts-backup-${new Date().toISOString().slice(0, 10)}.json`,
      content,
      'application/json',
    );
  };

  const handleExportSingle = (script: UserscriptRecord) => {
    const safeName = script.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 48);
    saveGeneratedFileDownload(
      `${safeName || 'script'}.user.js`,
      script.sourceCode,
      'application/javascript',
    );
  };

  const handleSaveGmValue = () => {
    if (!selectedScript || !newGmKey.trim()) return;
    let parsed: unknown = newGmVal;
    try {
      parsed = JSON.parse(newGmVal);
    } catch {
      parsed = newGmVal;
    }
    gmSetValue(selectedScript.id, newGmKey.trim(), parsed);
    setNewGmKey('');
    setNewGmVal('');
    setGmRefreshKey((k) => k + 1);
    showToast('Nilai GM_* disimpan');
  };

  const enabledCount = scripts.filter((s) => s.enabled).length;
  const errorCount = logs.filter((l) => l.level === 'error').length;
  const availableUpdatesCount = updateResults.filter((u) => u.hasUpdate).length;

  return (
    <div className="h-full flex flex-col bg-[#0A0A0B] text-[#F5F5F7] overflow-hidden">
      {/* Top Manager Navigation Bar (adapted from attached reference screenshot) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-2.5 bg-[#121216] border-b border-[#24242B] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <IfieLogo size={24} />
          <span className="font-display text-sm font-semibold tracking-tight text-zinc-100 whitespace-nowrap shrink-0">
            IFIE Userscripts
          </span>
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto max-w-full">
          {(
            [
              { id: 'installed', label: 'Installed Userscripts', icon: Code2 },
              { id: 'editor', label: 'Editor', icon: Edit3 },
              { id: 'logs', label: errorCount > 0 ? `Logs (${errorCount})` : 'Logs', icon: ScrollText },
              { id: 'settings', label: 'Settings', icon: Settings },
              { id: 'about', label: 'About', icon: Info },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#7C5CFF] text-white'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={toggleGlobalEnabled}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors ${
            settings.globalEnabled
              ? 'bg-[#30D158]/10 border-[#30D158]/30 text-[#30D158]'
              : 'bg-[#FF453A]/10 border-[#FF453A]/30 text-[#FF453A]'
          }`}
        >
          <span>{settings.globalEnabled ? 'Engine Aktif' : 'Engine Nonaktif'}</span>
        </button>
      </div>

      {/* Main Content Viewport */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === 'installed' && (
          <div className="max-w-7xl mx-auto p-4 md:p-6 space-y-4">
            {/* Search / Filter / Sort Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama script, domain @match, atau author..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#141418] border border-[#2A2A2E] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#7C5CFF]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#141418] border border-[#2A2A2E]">
                  {(
                    [
                      { id: 'all', label: `All (${scripts.length})` },
                      { id: 'enabled', label: `Enabled (${enabledCount})` },
                      { id: 'disabled', label: `Disabled (${scripts.length - enabledCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        filter === f.id
                          ? 'bg-[#26262F] text-zinc-100'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'name' | 'updated' | 'runs')}
                  aria-label="Urutkan script"
                  className="px-3 py-2 rounded-lg bg-[#141418] border border-[#2A2A2E] text-xs text-zinc-200 focus:outline-none focus:border-[#7C5CFF]"
                >
                  <option value="updated">Urutkan: Terakhir Diubah</option>
                  <option value="name">Urutkan: Nama (A-Z)</option>
                  <option value="runs">Urutkan: Run Count</option>
                </select>
              </div>
            </div>

            {/* Honest Architecture Strip */}
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#141418] border border-[#24242B] text-xs text-zinc-400">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#7C5CFF]" />
              <p className="leading-relaxed">
                Pada mode <strong className="text-zinc-200">Web</strong>, tombol{' '}
                <strong className="text-zinc-200">Run Now</strong> menjalankan script di sandbox
                JS nyata dengan proxy CORS-free untuk <code className="font-mono text-zinc-300">GM_xmlhttpRequest</code> dan storage per-script.
                Injeksi otomatis langsung ke DOM situs pihak ketiga berjalan penuh saat dikemas
                menjadi <strong className="text-zinc-200">Android APK</strong> melalui native{' '}
                <code className="font-mono text-zinc-300">IfieWebViewManager</code>.
              </p>
            </div>

            {/* Installed Userscripts Table (mirroring attached reference table columns) */}
            <div className="rounded-xl border border-[#2A2A2E] bg-[#121216] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#24242B] bg-[#17171C] text-zinc-400 font-medium">
                      <th className="py-2.5 px-3 w-12 text-center">#</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Name</th>
                      <th className="py-2.5 px-3 w-20">Version</th>
                      <th className="py-2.5 px-3 min-w-[110px]">Sites</th>
                      <th className="py-2.5 px-3 min-w-[110px]">Features</th>
                      <th className="py-2.5 px-3 w-14 text-center">Home</th>
                      <th className="py-2.5 px-3 w-16 text-right">Runs</th>
                      <th className="py-2.5 px-3 min-w-[105px]">Last Updated</th>
                      <th className="py-2.5 px-3 text-right min-w-[180px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202026]">
                    {filteredScripts.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 px-4 text-center text-zinc-500">
                          <p className="text-sm text-zinc-300 font-medium">
                            Tidak ada userscript yang cocok
                          </p>
                          <p className="text-xs mt-1">
                            Tambahkan script baru atau ubah kata kunci filter.
                          </p>
                          <button
                            type="button"
                            onClick={openNewScriptEditor}
                            className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5] inline-flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Buat Userscript Baru</span>
                          </button>
                        </td>
                      </tr>
                    ) : (
                      filteredScripts.map((script, idx) => {
                        const domains = extractSiteDomainsFromScript(script);
                        const dangerous = hasDangerousGrants(script.metadata);
                        const isSelected = selectedId === script.id;
                        return (
                          <tr
                            key={script.id}
                            className={`transition-colors hover:bg-white/[0.03] ${
                              isSelected ? 'bg-[#7C5CFF]/[0.07]' : ''
                            }`}
                          >
                            <td className="py-3 px-3 text-center text-zinc-500 font-mono tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedId(isSelected ? null : script.id)
                                }
                                className="flex items-center gap-2.5 text-left group min-w-0"
                              >
                                {domains[0] ? (
                                  <SiteFavicon url={`https://${domains[0]}`} size={20} />
                                ) : (
                                  <Code2 className="w-4 h-4 text-[#7C5CFF] shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <div className="font-medium text-zinc-100 group-hover:text-white truncate flex items-center gap-1.5">
                                    <span>{script.name}</span>
                                    {dangerous && (
                                      <ShieldAlert
                                        className="w-3.5 h-3.5 text-[#FF9F0A] shrink-0"
                                        aria-label="Memiliki izin sensitif"
                                      />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 truncate max-w-[260px]">
                                    {script.metadata.matches[0] ||
                                      script.metadata.includes[0] ||
                                      'No @match pattern'}
                                  </div>
                                </div>
                              </button>
                            </td>
                            <td className="py-3 px-3 font-mono text-zinc-300 tabular-nums">
                              {script.version}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5">
                                {domains.length > 0 ? (
                                  domains.map((d) => (
                                    <span key={d} title={d}>
                                      <SiteFavicon url={`https://${d}`} size={18} />
                                    </span>
                                  ))
                                ) : (
                                  <Globe className="w-4 h-4 text-zinc-600" />
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5 text-zinc-400">
                                {script.metadata.grants.includes('GM_xmlhttpRequest') && (
                                  <span title="GM_xmlhttpRequest (CORS bypass)">
                                    <Globe className="w-3.5 h-3.5 text-sky-400" />
                                  </span>
                                )}
                                {script.metadata.grants.includes('unsafeWindow') && (
                                  <span title="unsafeWindow (akses penuh)">
                                    <ShieldAlert className="w-3.5 h-3.5 text-[#FF453A]" />
                                  </span>
                                )}
                                {script.metadata.grants.includes('none') && (
                                  <span title="@grant none (konteks halaman)">
                                    <Lock className="w-3.5 h-3.5 text-zinc-500" />
                                  </span>
                                )}
                                {(script.metadata.grants.includes('GM_getValue') ||
                                  script.metadata.grants.includes('GM_setValue')) && (
                                  <span title="GM Storage">
                                    <Database className="w-3.5 h-3.5 text-emerald-400" />
                                  </span>
                                )}
                                {script.metadata.grants.includes('GM_addStyle') && (
                                  <span title="GM_addStyle">
                                    <Paintbrush className="w-3.5 h-3.5 text-[#B49DFF]" />
                                  </span>
                                )}
                                {script.metadata.grants.includes('GM_notification') && (
                                  <span title="GM_notification">
                                    <Bell className="w-3.5 h-3.5 text-amber-400" />
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center">
                              {script.metadata.homepage ? (
                                <button
                                  type="button"
                                  title={`Buka ${script.metadata.homepage}`}
                                  onClick={() => void navigateTo(script.metadata.homepage!)}
                                  className="inline-flex p-1 rounded hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-100"
                                >
                                  <Home className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <span className="text-zinc-600">—</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-zinc-300 tabular-nums">
                              {script.runCount}
                            </td>
                            <td className="py-3 px-3 text-zinc-400 whitespace-nowrap tabular-nums">
                              {formatRelativeTime(script.updatedAt)}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleScript(script.id)}
                                  aria-label={
                                    script.enabled
                                      ? `Nonaktifkan ${script.name}`
                                      : `Aktifkan ${script.name}`
                                  }
                                  title={script.enabled ? 'Aktif — klik untuk mematikan' : 'Nonaktif — klik untuk aktifkan'}
                                  className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                    script.enabled ? 'bg-[#30D158]' : 'bg-zinc-700'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                                      script.enabled ? 'translate-x-4' : 'translate-x-0'
                                    }`}
                                  />
                                </button>

                                <button
                                  type="button"
                                  disabled={runningId === script.id}
                                  onClick={() => void handleRunScript(script)}
                                  title="Jalankan sekarang (Run Now)"
                                  className="p-1.5 rounded-md text-zinc-400 hover:text-[#30D158] hover:bg-white/[0.07] disabled:opacity-40"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openEditScript(script.id)}
                                  title="Edit script"
                                  className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    duplicateScript(script.id);
                                    showToast('Script diduplikasi (status nonaktif)');
                                  }}
                                  title="Duplikasi script"
                                  className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07]"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>

                                {confirmDeleteId === script.id ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteScript(script.id);
                                      setConfirmDeleteId(null);
                                      if (selectedId === script.id) setSelectedId(null);
                                      showToast(`"${script.name}" dihapus`);
                                    }}
                                    className="px-2 py-1 rounded-md bg-[#FF453A] text-white text-[11px] font-semibold"
                                  >
                                    Hapus?
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(script.id)}
                                    title="Hapus script"
                                    className="p-1.5 rounded-md text-zinc-400 hover:text-[#FF453A] hover:bg-white/[0.07]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Action Bar matching attached reference */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#17171C] border-t border-[#24242B]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openNewScriptEditor}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>New userscript...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void checkForUpdates()}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${updateChecking ? 'animate-spin' : ''}`} />
                    <span>Check for updates</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import...</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAll}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export...</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Selected Script Detail & GM Storage Inspector */}
            {selectedScript && (
              <div className="rounded-xl border border-[#2A2A2E] bg-[#121216] p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#24242B] pb-4">
                  <div className="space-y-1 min-w-0">
                    <h2 className="text-base font-semibold text-zinc-100">
                      {selectedScript.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <span className="font-mono tabular-nums">v{selectedScript.version}</span>
                      <span>·</span>
                      <span>{selectedScript.metadata.author}</span>
                      <span>·</span>
                      <span className="font-mono">{selectedScript.metadata.runAt}</span>
                      <span>·</span>
                      <span>Asal: {selectedScript.sourceOrigin}</span>
                      <span>·</span>
                      <span className="tabular-nums">
                        Run: {selectedScript.runCount} ({formatRelativeTime(selectedScript.lastRunAt)})
                      </span>
                    </div>
                    {selectedScript.metadata.description && (
                      <p className="text-xs text-zinc-300 pt-1">
                        {selectedScript.metadata.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleRunScript(selectedScript)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5] inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Run Now</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditScript(selectedScript.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-100 inline-flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Kode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportSingle(selectedScript)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-100 inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.user.js</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Tutup detail"
                      className="p-1.5 rounded-lg text-zinc-400 hover:bg-white/[0.06]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Metadata Validation Summary */}
                {validateUserscriptMetadata(selectedScript.sourceCode, selectedScript.metadata).length >
                  0 && (
                  <div className="space-y-1.5 text-xs">
                    {validateUserscriptMetadata(
                      selectedScript.sourceCode,
                      selectedScript.metadata,
                    ).map((w) => (
                      <div
                        key={w.code}
                        className={
                          w.level === 'danger'
                            ? 'text-[#FF453A]'
                            : w.level === 'warning'
                              ? 'text-[#FF9F0A]'
                              : 'text-zinc-400'
                        }
                      >
                        {w.message}
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Last Execution Output */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                      <Terminal className="w-3.5 h-3.5 text-[#7C5CFF]" />
                      <span>Hasil Eksekusi Terakhir</span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0A0A0B] border border-[#24242B] font-mono text-[11px] min-h-[120px] max-h-56 overflow-y-auto space-y-1.5">
                      {lastRunResult?.scriptId === selectedScript.id ? (
                        <>
                          <div
                            className={
                              lastRunResult.result.ok ? 'text-[#30D158]' : 'text-[#FF453A]'
                            }
                          >
                            {lastRunResult.result.ok ? 'OK' : 'ERROR'} ·{' '}
                            {lastRunResult.result.durationMs}ms
                            {lastRunResult.result.error ? ` — ${lastRunResult.result.error}` : ''}
                          </div>
                          {lastRunResult.result.logs.map((l, idx) => (
                            <div
                              key={idx}
                              className={
                                l.level === 'error'
                                  ? 'text-[#FF453A]'
                                  : l.level === 'warn'
                                    ? 'text-[#FF9F0A]'
                                    : 'text-zinc-300'
                              }
                            >
                              [{l.level}] {l.message}
                            </div>
                          ))}
                          {lastRunResult.result.injectedStyles.length > 0 && (
                            <div className="pt-1 text-[#B49DFF]">
                              CSS GM_addStyle ditangkap ({lastRunResult.result.injectedStyles.length}{' '}
                              blok)
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="text-zinc-500">
                          Klik "Run Now" untuk menguji eksekusi script ini di sandbox Web IFIE.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Per-script GM_* Storage Inspector */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                      <Database className="w-3.5 h-3.5 text-[#30D158]" />
                      <span>GM Storage (Terisolasi per Script)</span>
                    </div>
                    <div className="rounded-xl bg-[#0A0A0B] border border-[#24242B] p-3 space-y-2.5 text-xs">
                      <div className="max-h-36 overflow-y-auto space-y-1.5">
                        {Object.keys(selectedGmValues).length === 0 ? (
                          <div className="text-zinc-500 text-[11px]">
                            Belum ada key yang disimpan oleh script ini.
                          </div>
                        ) : (
                          Object.entries(selectedGmValues).map(([k, v]) => (
                            <div
                              key={k}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#141418] font-mono text-[11px]"
                            >
                              <div className="min-w-0 truncate">
                                <span className="text-[#B49DFF]">{k}</span>
                                <span className="text-zinc-600"> = </span>
                                <span className="text-emerald-300">{JSON.stringify(v)}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  gmDeleteValue(selectedScript.id, k);
                                  setGmRefreshKey((x) => x + 1);
                                }}
                                aria-label={`Hapus key ${k}`}
                                className="text-zinc-500 hover:text-[#FF453A]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-[#24242B]">
                        <input
                          type="text"
                          value={newGmKey}
                          onChange={(e) => setNewGmKey(e.target.value)}
                          placeholder="Key"
                          className="w-28 px-2 py-1.5 rounded-md bg-[#141418] border border-[#2A2A2E] text-[11px] font-mono text-zinc-100 focus:outline-none focus:border-[#7C5CFF]"
                        />
                        <input
                          type="text"
                          value={newGmVal}
                          onChange={(e) => setNewGmVal(e.target.value)}
                          placeholder="Nilai / JSON"
                          className="flex-1 min-w-0 px-2 py-1.5 rounded-md bg-[#141418] border border-[#2A2A2E] text-[11px] font-mono text-zinc-100 focus:outline-none focus:border-[#7C5CFF]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveGmValue}
                          className="px-2.5 py-1.5 rounded-md bg-[#25252E] hover:bg-[#30303B] text-[11px] font-medium text-zinc-100"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'editor' && (
          <div className="h-full flex flex-col p-4 md:p-6 gap-3 max-w-7xl mx-auto">
            {/* Script switcher bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
              <button
                type="button"
                onClick={openNewScriptEditor}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
                  editingScriptId === null
                    ? 'bg-[#1D1D24] border-[#7C5CFF] text-white'
                    : 'bg-[#141418] border-[#2A2A2E] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Script Baru</span>
              </button>
              {scripts.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => openEditScript(sc.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    editingScriptId === sc.id
                      ? 'bg-[#1D1D24] border-[#7C5CFF] text-white'
                      : 'bg-[#141418] border-[#2A2A2E] text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {sc.name}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0">
              <JsCodeEditor
                value={editorDraft}
                onChange={setEditorDraft}
                tabSize={settings.tabSize}
                scriptTitle={
                  editingScriptId
                    ? scripts.find((s) => s.id === editingScriptId)?.name
                    : '<New userscript>'
                }
                onCancel={() => setActiveTab('installed')}
                onSave={() => {
                  const res = saveEditorDraft();
                  showToast(res.message);
                  if (res.ok) setActiveTab('installed');
                }}
              />
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Log Internal & GM_log Console
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Output terisolasi dari userscript agar tidak mencemari console halaman asli.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#141418] border border-[#2A2A2E]">
                  {(['all', 'log', 'warn', 'error'] as const).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setLogLevelFilter(lv)}
                      className={`px-2.5 py-1 rounded-md text-xs capitalize ${
                        logLevelFilter === lv
                          ? 'bg-[#26262F] text-zinc-100'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {lv}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearLogs}
                  className="px-3 py-1.5 rounded-lg text-xs bg-[#25252E] hover:bg-[#30303B] text-zinc-200"
                >
                  Bersihkan Log
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#2A2A2E] bg-[#121216] divide-y divide-[#202026] font-mono text-xs overflow-hidden">
              {filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-zinc-500 font-sans">
                  Belum ada catatan log. Jalankan userscript untuk melihat output GM_log atau error.
                </div>
              ) : (
                filteredLogs.map((l) => (
                  <div key={l.id} className="px-4 py-2.5 flex items-start gap-3">
                    <span className="text-[11px] text-zinc-500 shrink-0 tabular-nums">
                      {new Date(l.timestamp).toLocaleTimeString()}
                    </span>
                    <span
                      className={`text-[11px] font-semibold uppercase w-12 shrink-0 ${
                        l.level === 'error'
                          ? 'text-[#FF453A]'
                          : l.level === 'warn'
                            ? 'text-[#FF9F0A]'
                            : l.level === 'info'
                              ? 'text-sky-400'
                              : 'text-[#30D158]'
                      }`}
                    >
                      {l.level}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="text-zinc-400">{l.scriptName}: </span>
                      <span className="text-zinc-100 break-words">{l.message}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="max-w-5xl mx-auto p-4 md:p-6">
            <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] rounded-xl border border-[#2A2A2E] bg-[#121216] overflow-hidden min-h-[420px]">
              {/* Settings Sidebar (mirroring attached reference left nav) */}
              <aside className="border-b md:border-b-0 md:border-r border-[#24242B] p-2.5 space-y-1 bg-[#141418]">
                {(
                  [
                    { id: 'general', label: 'General' },
                    { id: 'permissions', label: 'Permissions' },
                    { id: 'updates', label: 'Script Updates' },
                    { id: 'privacy', label: 'Privacy & Hardening' },
                    { id: 'android', label: 'Android WebView' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSettingsSection(item.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      settingsSection === item.id
                        ? 'bg-[#7C5CFF] text-white'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </aside>

              {/* Settings Body */}
              <div className="p-5 md:p-6 space-y-5 text-xs">
                {settingsSection === 'general' && (
                  <>
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-100">General Settings</h3>
                      <p className="text-zinc-400 mt-0.5">
                        Atur perilaku injeksi userscript, indentasi editor, dan console.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <label className="flex items-center justify-between gap-4 py-2 border-b border-[#202026]">
                        <div>
                          <div className="text-zinc-100 font-medium">Enable script injection</div>
                          <div className="text-zinc-500 text-[11px]">
                            Sakelar utama untuk mengizinkan injeksi userscript.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.enableInjection}
                          onChange={(e) => updateSettings({ enableInjection: e.target.checked })}
                          className="accent-[#7C5CFF] w-4 h-4"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 py-2 border-b border-[#202026]">
                        <div>
                          <div className="text-zinc-100 font-medium">
                            Arahkan console.log ke GM_log
                          </div>
                          <div className="text-zinc-500 text-[11px]">
                            Menjaga console halaman tetap bersih pada script sandboxed.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.routeConsoleToGmLog}
                          onChange={(e) => updateSettings({ routeConsoleToGmLog: e.target.checked })}
                          className="accent-[#7C5CFF] w-4 h-4"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 py-2 border-b border-[#202026]">
                        <div>
                          <div className="text-zinc-100 font-medium">Show sandboxed scripts</div>
                          <div className="text-zinc-500 text-[11px]">
                            Tampilkan indikator izin sensitif pada daftar script.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.showSandboxedScripts}
                          onChange={(e) =>
                            updateSettings({ showSandboxedScripts: e.target.checked })
                          }
                          className="accent-[#7C5CFF] w-4 h-4"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-4 py-2 border-b border-[#202026]">
                        <div>
                          <div className="text-zinc-100 font-medium">Enable debugging</div>
                          <div className="text-zinc-500 text-[11px]">
                            Catat log debug tambahan ke konsol internal.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.enableDebugging}
                          onChange={(e) => updateSettings({ enableDebugging: e.target.checked })}
                          className="accent-[#7C5CFF] w-4 h-4"
                        />
                      </label>

                      <div className="flex items-center justify-between gap-4 py-2">
                        <span className="text-zinc-100 font-medium">Editor Tab Size</span>
                        <select
                          value={settings.tabSize}
                          onChange={(e) =>
                            updateSettings({ tabSize: Number(e.target.value) === 4 ? 4 : 2 })
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#0E0E12] border border-[#2A2A2E] text-zinc-100"
                        >
                          <option value={2}>2 spasi</option>
                          <option value={4}>4 spasi</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {settingsSection === 'permissions' && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-zinc-100">Permission Model</h3>
                    <div className="space-y-2.5 text-zinc-300 leading-relaxed">
                      <p>
                        • Script baru hasil import file, URL, maupun backup JSON selalu berstatus{' '}
                        <strong className="text-zinc-100">nonaktif</strong> hingga Anda review
                        metadata dan menyetujuinya.
                      </p>
                      <p>
                        • API berbahaya seperti <code className="font-mono">GM_xmlhttpRequest</code>{' '}
                        dan <code className="font-mono">unsafeWindow</code> ditandai peringatan
                        eksplisit di editor, modal review, dan tabel utama.
                      </p>
                      <p>
                        • <code className="font-mono">@grant none</code> menjalankan script di
                        konteks halaman langsung (tanpa sandbox proxy), mengikuti perilaku standar
                        Tampermonkey.
                      </p>
                    </div>
                  </div>
                )}

                {settingsSection === 'updates' && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-zinc-100">Script Updates</h3>
                    <div className="flex items-center justify-between gap-4 py-2 border-b border-[#202026]">
                      <div>
                        <div className="text-zinc-100 font-medium">Update check interval</div>
                        <div className="text-zinc-500 text-[11px]">
                          Pembaruan tidak pernah mengganti script secara otomatis tanpa persetujuan.
                        </div>
                      </div>
                      <select
                        value={settings.updateCheckInterval}
                        onChange={(e) =>
                          updateSettings({
                            updateCheckInterval: e.target.value as
                              | 'manual'
                              | 'hourly'
                              | 'daily'
                              | 'weekly',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0E0E12] border border-[#2A2A2E] text-zinc-100"
                      >
                        <option value="manual">Manual</option>
                        <option value="hourly">Setiap jam</option>
                        <option value="daily">Harian</option>
                        <option value="weekly">Mingguan</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => void checkForUpdates()}
                      className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5]"
                    >
                      Cek Pembaruan Sekarang
                    </button>
                  </div>
                )}

                {settingsSection === 'privacy' && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Privacy & Fingerprint Hardening
                    </h3>
                    <label className="flex items-center justify-between gap-4 py-2 border-b border-[#202026]">
                      <div>
                        <div className="text-zinc-100 font-medium">Wajibkan HTTPS</div>
                        <div className="text-zinc-500 text-[11px]">
                          Blokir fetch <code className="font-mono">http://</code> untuk{' '}
                          <code className="font-mono">GM_xmlhttpRequest</code>,{' '}
                          <code className="font-mono">@require</code>, dan{' '}
                          <code className="font-mono">@resource</code>.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.enforceHttpsOnly}
                        onChange={(e) => updateSettings({ enforceHttpsOnly: e.target.checked })}
                        className="accent-[#7C5CFF] w-4 h-4"
                      />
                    </label>
                    <div className="space-y-2 text-zinc-300 leading-relaxed">
                      <div className="flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#30D158] shrink-0 mt-0.5" />
                        <span>
                          Telemetry dimatikan permanen — IFIE tidak mengirim data penggunaan ke
                          server eksternal.
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#30D158] shrink-0 mt-0.5" />
                        <span>
                          Standar perilaku browser dijaga: <code className="font-mono">canvas</code>,{' '}
                          <code className="font-mono">WebGL</code>,{' '}
                          <code className="font-mono">timezone</code>, dan{' '}
                          <code className="font-mono">EventTarget.addEventListener</code> tidak
                          dipatch secara global.
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {settingsSection === 'android' && (
                  <div className="space-y-3 text-zinc-300 leading-relaxed">
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Integrasi Native Android APK
                    </h3>
                    <p>
                      Seluruh modul Kotlin tanpa dependency eksternal berat sudah tersedia di folder{' '}
                      <code className="font-mono text-zinc-100">android/native/userscript/</code>:
                    </p>
                    <ul className="space-y-1.5 list-disc pl-5 font-mono text-[11px] text-zinc-400">
                      <li>UserscriptModels.kt & UserscriptParser.kt</li>
                      <li>UrlMatcher.kt (@match, @include, @exclude, regex)</li>
                      <li>UserscriptStorage.kt (SQLiteOpenHelper + GM_* namespace)</li>
                      <li>UserscriptHttpClient.kt (HttpURLConnection bypass CORS)</li>
                      <li>UserscriptInjector.kt (sandbox + SPA MutationObserver)</li>
                      <li>IfieUserscriptPlugin.kt (Capacitor bridge)</li>
                    </ul>
                    <p className="text-zinc-400">
                      Catatan jujur: untuk injeksi <code className="font-mono">document-start</code>{' '}
                      yang benar-benar berjalan sebelum parsing HTML di Android WebView, verifikasi
                      dependency <code className="font-mono">androidx.webkit</code> di Gradle agar
                      dapat memakai <code className="font-mono">addDocumentStartJavaScript</code>.
                    </p>
                  </div>
                )}

                <div className="pt-4 border-t border-[#24242B] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetSettings();
                      showToast('Pengaturan direset ke default');
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-200"
                  >
                    Reset Default
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'about' && (
          <div className="max-w-lg mx-auto p-6 md:py-16">
            <div className="rounded-2xl border border-[#2A2A2E] bg-[#141418] p-8 space-y-5 text-center">
              <div className="w-20 h-20 rounded-2xl bg-[#1D1D24] border border-[#2A2A2E] mx-auto flex items-center justify-center">
                <IfieLogo size={46} />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-zinc-100">
                  IFIE Userscripts
                </h2>
                <p className="text-xs font-mono text-zinc-400">v1.0.0 · Hybrid Web & Android APK</p>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Manajer userscript bawaan IFIE Browser dengan isolasi sandbox, parser metadata
                kompatibel Tampermonkey, proxy HTTP bebas CORS yang aman, dan bridge Kotlin siap
                Android WebView. Tanpa telemetry.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('installed')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5]"
                >
                  Kembali ke Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => void navigateTo('ifie://settings')}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#30303B] text-zinc-200 inline-flex items-center gap-1.5"
                >
                  <span>Setelan Browser</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Update Check Dialog (matching attached reference bottom-center modal) */}
      {updateModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          onClick={() => setUpdateModalOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Hasil cek pembaruan userscript"
            onClick={(e) => e.stopPropagation()}
            className="animate-ifie-pop w-full max-w-md rounded-2xl bg-[#141418] border border-[#2A2A2E] p-6 text-center space-y-4 text-[#F5F5F7]"
          >
            {updateChecking ? (
              <>
                <RefreshCw className="w-9 h-9 text-[#7C5CFF] animate-spin mx-auto" />
                <div className="text-sm font-semibold">Memeriksa pembaruan script...</div>
              </>
            ) : availableUpdatesCount === 0 ? (
              <>
                <CheckCircle2 className="w-11 h-11 text-[#30D158] mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-base font-semibold">Semua script sudah terbaru</h3>
                  <p className="text-xs text-zinc-400">
                    {updateResults.length === 0
                      ? 'Belum ada script dengan metadata @updateURL atau @downloadURL.'
                      : `${updateResults.length} script telah diperiksa dan tidak ada versi lebih baru.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(false)}
                  className="px-6 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5]"
                >
                  OK
                </button>
              </>
            ) : (
              <div className="text-left space-y-3">
                <h3 className="text-sm font-semibold text-center">
                  {availableUpdatesCount} Pembaruan Tersedia
                </h3>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {updateResults
                    .filter((u) => u.hasUpdate)
                    .map((u) => (
                      <div
                        key={u.scriptId}
                        className="p-3 rounded-xl bg-[#1A1A21] border border-[#2A2A2E] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-100 truncate">
                            {u.scriptName}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-400">
                            {u.currentVersion} → {u.remoteVersion}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            applyUpdate(u);
                            showToast(`"${u.scriptName}" diperbarui ke v${u.remoteVersion}`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#30D158] text-zinc-950 font-semibold whitespace-nowrap"
                        >
                          Perbarui
                        </button>
                      </div>
                    ))}
                </div>
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setUpdateModalOpen(false)}
                    className="px-5 py-2 rounded-lg text-xs font-medium bg-[#25252E] text-zinc-200"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ImportUserscriptModal
        onInstalled={(name) => showToast(`Berhasil memasang: ${name}`)}
      />
    </div>
  );
}
