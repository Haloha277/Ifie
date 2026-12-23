import {
  CheckCircle2,
  FileCode2,
  FilePlus2,
  Info,
  LayoutDashboard,
  Play,
  RefreshCw,
  ScrollText,
  Settings,
  XCircle,
} from 'lucide-react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { useUserscriptStore } from '../../stores/useUserscriptStore';
import { isInternalUrl } from '../../utils/url';
import { IfieLogo } from '../icons/IfieLogo';

export function UserscriptPopupPopover() {
  const popupOpen = useUserscriptStore((s) => s.popupOpen);
  const setPopupOpen = useUserscriptStore((s) => s.setPopupOpen);
  const settings = useUserscriptStore((s) => s.settings);
  const scripts = useUserscriptStore((s) => s.scripts);
  const toggleGlobalEnabled = useUserscriptStore((s) => s.toggleGlobalEnabled);
  const toggleScript = useUserscriptStore((s) => s.toggleScript);
  const setActiveTab = useUserscriptStore((s) => s.setActiveTab);
  const openNewScriptEditor = useUserscriptStore((s) => s.openNewScriptEditor);
  const checkForUpdates = useUserscriptStore((s) => s.checkForUpdates);
  const runScriptNow = useUserscriptStore((s) => s.runScriptNow);
  const getMatchingScripts = useUserscriptStore((s) => s.getMatchingScripts);

  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const createTab = useBrowserStore((s) => s.createTab);
  const showToast = useBrowserStore((s) => s.showToast);

  if (!popupOpen) return null;

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const isWeb = !isInternalUrl(activeTab.url);
  const matched = isWeb ? getMatchingScripts(activeTab.url) : [];
  const enabledCount = scripts.filter((s) => s.enabled).length;

  const close = () => setPopupOpen(false);

  const goManager = (subTab: 'installed' | 'logs' | 'settings' | 'about') => {
    setActiveTab(subTab);
    close();
    void navigateTo('ifie://userscripts');
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end md:items-start justify-center md:justify-end bg-black/50 backdrop-blur-[2px] md:p-3 md:pt-14 md:pr-12"
      onClick={close}
    >
      <div
        role="dialog"
        aria-label="IFIE Userscripts Menu"
        onClick={(e) => e.stopPropagation()}
        className="animate-ifie-sheet w-full md:w-[310px] rounded-t-3xl md:rounded-2xl bg-[#141418] border border-[#2A2A2E] shadow-2xl overflow-hidden text-[#F5F5F7]"
      >
        {/* Header (matching Tampermonkey popup top card) */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[#24242B]">
          <div className="flex items-center gap-2.5 min-w-0">
            <IfieLogo size={26} />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-zinc-100 truncate">
                IFIE Userscripts
              </div>
              <div className="text-[11px] text-zinc-400 tabular-nums">
                {enabledCount} aktif dari {scripts.length} script
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => goManager('settings')}
            aria-label="Pengaturan userscript"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Enable/Disable Banner */}
        <button
          type="button"
          onClick={toggleGlobalEnabled}
          className={`w-full flex items-center justify-between px-4 py-3 text-xs font-semibold border-b border-[#24242B] transition-colors ${
            settings.globalEnabled
              ? 'bg-[#30D158]/10 text-[#30D158] hover:bg-[#30D158]/15'
              : 'bg-[#FF453A]/10 text-[#FF453A] hover:bg-[#FF453A]/15'
          }`}
        >
          <span className="flex items-center gap-2.5">
            {settings.globalEnabled ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <XCircle className="w-4 h-4" />
            )}
            <span>
              {settings.globalEnabled ? 'Userscripts aktif' : 'Userscripts dinonaktifkan'}
            </span>
          </span>
          <span className="text-[11px] opacity-80">Ubah</span>
        </button>

        {/* Matched scripts on active page */}
        {isWeb && (
          <div className="px-3 py-2.5 border-b border-[#24242B] space-y-1.5">
            <div className="px-1 text-[11px] text-zinc-400">
              Cocok untuk halaman ini ({matched.length})
            </div>
            {matched.length === 0 ? (
              <p className="px-1 text-[11px] text-zinc-500">
                Tidak ada script aktif yang cocok dengan URL ini.
              </p>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {matched.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#1B1B22]"
                  >
                    <span className="flex items-center gap-2 min-w-0 text-xs text-zinc-100">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 text-[#7C5CFF]" />
                      <span className="truncate">{sc.name}</span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Jalankan sekarang"
                        onClick={() => {
                          void runScriptNow(sc.id, activeTab.url, {
                            onOpenTab: (url, active) => createTab({ url, background: active === false }),
                            onNotify: (t, msg) => showToast(`${t}: ${msg}`),
                          }).then((res) => {
                            showToast(
                              res?.ok
                                ? `"${sc.name}" dijalankan (${res.durationMs}ms)`
                                : `Error: ${res?.error || 'Gagal'}`,
                            );
                          });
                        }}
                        className="p-1 rounded hover:bg-white/10 text-zinc-300"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleScript(sc.id)}
                        className={`text-[11px] px-1.5 py-0.5 rounded ${
                          sc.enabled ? 'text-[#30D158]' : 'text-zinc-500'
                        }`}
                      >
                        {sc.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Menu Links matching reference */}
        <div className="p-2 space-y-0.5 text-xs">
          <button
            type="button"
            onClick={() => goManager('installed')}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.06] text-zinc-100"
          >
            <LayoutDashboard className="w-4 h-4 text-zinc-400" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => goManager('settings')}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.06] text-zinc-100"
          >
            <Settings className="w-4 h-4 text-zinc-400" />
            <span>Pengaturan</span>
          </button>

          <button
            type="button"
            onClick={() => goManager('logs')}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.06] text-zinc-100"
          >
            <ScrollText className="w-4 h-4 text-zinc-400" />
            <span>Log & Console</span>
          </button>

          <div className="my-1.5 border-t border-[#24242B]" />

          <button
            type="button"
            onClick={() => {
              openNewScriptEditor();
              void navigateTo('ifie://userscripts');
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.06] text-zinc-100"
          >
            <FilePlus2 className="w-4 h-4 text-zinc-400" />
            <span>Buat script baru...</span>
          </button>

          <button
            type="button"
            onClick={() => {
              close();
              void navigateTo('ifie://userscripts');
              void checkForUpdates();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.06] text-zinc-100"
          >
            <RefreshCw className="w-4 h-4 text-zinc-400" />
            <span>Cek pembaruan script</span>
          </button>

          <button
            type="button"
            onClick={() => goManager('about')}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.06] text-zinc-100"
          >
            <Info className="w-4 h-4 text-zinc-400" />
            <span>Tentang IFIE Userscripts</span>
          </button>
        </div>
      </div>
    </div>
  );
}
