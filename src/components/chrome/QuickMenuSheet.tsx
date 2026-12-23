import {
  Bookmark,
  Bot,
  Clock,
  Download,
  FileArchive,
  FileCode2,
  Gauge,
  Moon,
  Palette,
  Puzzle,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  connectVpn,
  disconnectVpn,
  fetchVpnStatus,
  type VpnStatusSnapshot,
} from '../../services/vpnBridge';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { IfieLogo } from '../icons/IfieLogo';

export function QuickMenuSheet() {
  const open = useBrowserStore((s) => s.quickMenuOpen);
  const settings = useBrowserStore((s) => s.settings);
  const updateSettings = useBrowserStore((s) => s.updateSettings);
  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const showToast = useBrowserStore((s) => s.showToast);

  const [vpn, setVpn] = useState<VpnStatusSnapshot | null>(null);
  const [vpnBusy, setVpnBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void fetchVpnStatus()
      .then((s) => {
        setVpn(s);
        if (s.connected !== settings.vpnGuardEnabled) {
          updateSettings({ vpnGuardEnabled: s.connected });
        }
      })
      .catch(() => {
        // Ignore
      });
  }, [open]);

  if (!open) return null;

  const close = () => setUiOverlay('quickMenuOpen', false);

  const openRoute = (route: string) => {
    close();
    void navigateTo(route);
  };

  const handleToggleVpn = async () => {
    if (vpnBusy) return;
    setVpnBusy(true);
    try {
      const next = vpn?.connected ? await disconnectVpn() : await connectVpn({ protocol: vpn?.protocol || 'auto' });
      setVpn(next);
      updateSettings({ vpnGuardEnabled: next.connected });
      showToast(
        next.connected
          ? `Encrypted DNS aktif (${next.dnsResolverName})`
          : 'Encrypted DNS dinonaktifkan',
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengubah status DNS protection');
    } finally {
      setVpnBusy(false);
    }
  };

  const vpnActive = Boolean(vpn?.connected ?? settings.vpnGuardEnabled);

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] px-3 pt-[max(12px,env(safe-area-inset-top,0px))] pb-[calc(env(safe-area-inset-bottom,0px)+14px)] md:p-4"
      onClick={close}
    >
      <div
        role="dialog"
        aria-label="IFIE Quick Menu"
        onClick={(e) => e.stopPropagation()}
        className="animate-ifie-sheet w-full md:max-w-[420px] max-h-[82dvh] overflow-y-auto rounded-3xl md:rounded-2xl bg-white dark:bg-[#17171C] border border-zinc-200 dark:border-white/[0.09] shadow-2xl p-4 space-y-4"
      >
        {/* Header Card (Reference Frame 015 & 063) */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-100 dark:bg-[#202027]">
          <div className="flex items-center gap-3 min-w-0">
            <IfieLogo size={32} />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                IFIE Browser
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {vpnActive
                  ? `DNS terenkripsi · ${vpn?.dnsResolverName || 'Aktif'}`
                  : 'Profil Lokal · Siap Android APK'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openRoute('ifie://settings')}
            aria-label="Open settings"
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-white dark:bg-[#2A2A33] text-zinc-700 dark:text-zinc-200 hover:opacity-90 shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Quick Toggle Tiles (Reference Frame 015 & 063) */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            disabled={vpnBusy}
            onClick={() => void handleToggleVpn()}
            className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.05] transition-colors"
          >
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                vpnActive
                  ? 'text-white bg-emerald-500'
                  : 'bg-zinc-200 dark:bg-[#26262F] text-zinc-600 dark:text-zinc-300'
              }`}
            >
              <Shield className={`w-4 h-4 ${vpnBusy ? 'animate-pulse' : ''}`} />
            </span>
            <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 text-center leading-tight">
              {vpnBusy ? 'Proses...' : vpnActive ? 'DNS Aktif' : 'DNS Protect'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ dataSaverEnabled: !settings.dataSaverEnabled })}
            className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.05] transition-colors"
          >
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                settings.dataSaverEnabled
                  ? 'text-white'
                  : 'bg-zinc-200 dark:bg-[#26262F] text-zinc-600 dark:text-zinc-300'
              }`}
              style={settings.dataSaverEnabled ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
            >
              <Gauge className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 text-center leading-tight">
              Hemat Data
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ adBlockerEnabled: !settings.adBlockerEnabled })}
            className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.05] transition-colors"
          >
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                settings.adBlockerEnabled
                  ? 'text-white'
                  : 'bg-zinc-200 dark:bg-[#26262F] text-zinc-600 dark:text-zinc-300'
              }`}
              style={settings.adBlockerEnabled ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
            >
              <ShieldCheck className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 text-center leading-tight">
              Blokir Iklan
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateSettings({
                theme: settings.theme === 'dark' ? 'light' : 'dark',
                nightMode: settings.theme !== 'dark',
              })
            }
            className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.05] transition-colors"
          >
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                settings.theme === 'dark'
                  ? 'text-white'
                  : 'bg-zinc-200 dark:bg-[#26262F] text-zinc-600 dark:text-zinc-300'
              }`}
              style={settings.theme === 'dark' ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
            >
              <Moon className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 text-center leading-tight">
              Mode Gelap
            </span>
          </button>
        </div>

        {/* Tanya AI Trigger */}
        <button
          type="button"
          onClick={() => {
            close();
            setUiOverlay('aiDrawerOpen', true);
          }}
          className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl bg-zinc-100 dark:bg-[#212128] hover:bg-zinc-200/80 dark:hover:bg-[#292932] transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--ifie-accent)' }} />
            <span>Tanya IFIE AI</span>
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">OpenRouter / Auto</span>
        </button>

        {/* 2-Column Action Grid (Reference Frame 015) */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => openRoute('ifie://bookmarks')}
            className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-[#202027] hover:bg-zinc-200/70 dark:hover:bg-[#282831] text-sm font-medium text-zinc-800 dark:text-zinc-100"
          >
            <Bookmark className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Bookmark</span>
          </button>

          <button
            type="button"
            onClick={() => openRoute('ifie://downloads')}
            className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-[#202027] hover:bg-zinc-200/70 dark:hover:bg-[#282831] text-sm font-medium text-zinc-800 dark:text-zinc-100"
          >
            <Download className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Unduhan</span>
          </button>

          <button
            type="button"
            onClick={() => openRoute('ifie://history')}
            className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-[#202027] hover:bg-zinc-200/70 dark:hover:bg-[#282831] text-sm font-medium text-zinc-800 dark:text-zinc-100"
          >
            <Clock className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Riwayat</span>
          </button>

          <button
            type="button"
            onClick={() => openRoute('ifie://offline')}
            className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-[#202027] hover:bg-zinc-200/70 dark:hover:bg-[#282831] text-sm font-medium text-zinc-800 dark:text-zinc-100"
          >
            <FileArchive className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Halaman Offline</span>
          </button>

          <button
            type="button"
            onClick={() => {
              close();
              setUiOverlay('automationDrawerOpen', true);
            }}
            className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-[#202027] hover:bg-zinc-200/70 dark:hover:bg-[#282831] text-sm font-medium text-zinc-800 dark:text-zinc-100"
          >
            <Bot className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Automation</span>
          </button>

          <button
            type="button"
            onClick={() => openRoute('ifie://extensions')}
            className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-[#202027] hover:bg-zinc-200/70 dark:hover:bg-[#282831] text-sm font-medium text-zinc-800 dark:text-zinc-100"
          >
            <Puzzle className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Ekstensi</span>
          </button>

          <button
            type="button"
            onClick={() => openRoute('ifie://userscripts')}
            className="col-span-2 flex items-center justify-between px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-[#202027] hover:bg-zinc-200/70 dark:hover:bg-[#282831] text-sm font-medium text-zinc-800 dark:text-zinc-100"
          >
            <span className="flex items-center gap-3">
              <FileCode2 className="w-4 h-4 text-[#7C5CFF]" />
              <span>Userscripts</span>
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">Manager & Editor</span>
          </button>
        </div>

        {/* Lower Navigation List */}
        <div className="space-y-1 pt-1 border-t border-zinc-200 dark:border-white/[0.07]">
          <button
            type="button"
            onClick={() => openRoute('ifie://settings')}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.05] text-sm text-zinc-800 dark:text-zinc-200"
          >
            <span className="flex items-center gap-3">
              <Palette className="w-4 h-4 text-zinc-500" />
              <span>Penampilan & Setelan</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              close();
              setUiOverlay('clearDataModalOpen', true);
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.05] text-sm text-rose-600 dark:text-rose-400"
          >
            <span className="flex items-center gap-3">
              <Trash2 className="w-4 h-4" />
              <span>Hapus Data Penjelajahan</span>
            </span>
          </button>
        </div>

        {/* Prominent VPN Banner Card (Reference Frames 015-017) */}
        <button
          type="button"
          onClick={() => openRoute('ifie://vpn')}
          className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-left transition-colors ${
            vpnActive
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-zinc-100 dark:bg-[#202028] border-zinc-200 dark:border-white/[0.08]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                vpnActive ? 'bg-emerald-500 text-white' : 'bg-zinc-200 dark:bg-white/10 text-zinc-500'
              }`}
            >
              <Shield className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                Encrypted DNS {vpnActive ? '· Aktif' : '· Nonaktif'}
              </div>
              <div className="text-[11px] text-zinc-500 truncate">
                {vpnActive
                  ? `${vpn?.dnsResolverName || 'DNS-over-HTTPS'} · DNS-only`
                  : 'DNS-over-HTTPS · bukan full traffic VPN'}
              </div>
            </div>
          </div>
          <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--ifie-accent)' }}>
            Buka
          </span>
        </button>

        <button
          type="button"
          onClick={close}
          className="md:hidden w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-white/[0.06] text-xs font-medium text-zinc-600 dark:text-zinc-300"
        >
          <X className="w-3.5 h-3.5" />
          <span>Tutup</span>
        </button>
      </div>
    </div>
  );
}
