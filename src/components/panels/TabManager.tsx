import {
  Check,
  Copy,
  Layers,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { getDisplayHost, isInternalUrl } from '../../utils/url';
import { IfieLogo } from '../icons/IfieLogo';
import { SiteFavicon } from '../icons/SiteFavicon';

export function TabManager() {
  const open = useBrowserStore((s) => s.tabManagerOpen);
  const filter = useBrowserStore((s) => s.tabManagerFilter);
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const closedTabs = useBrowserStore((s) => s.closedTabs);

  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const setTabManagerFilter = useBrowserStore((s) => s.setTabManagerFilter);
  const switchTab = useBrowserStore((s) => s.switchTab);
  const closeTab = useBrowserStore((s) => s.closeTab);
  const createTab = useBrowserStore((s) => s.createTab);
  const duplicateTab = useBrowserStore((s) => s.duplicateTab);
  const togglePinTab = useBrowserStore((s) => s.togglePinTab);
  const restoreClosedTab = useBrowserStore((s) => s.restoreClosedTab);
  const closeAllTabs = useBrowserStore((s) => s.closeAllTabs);

  const [query, setQuery] = useState('');

  const filteredTabs = useMemo(() => {
    const isPrivateView = filter === 'private';
    const q = query.trim().toLowerCase();
    return tabs.filter(
      (t) =>
        t.isPrivate === isPrivateView &&
        (!q || t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q)),
    );
  }, [tabs, filter, query]);

  if (!open) return null;

  const normalCount = tabs.filter((t) => !t.isPrivate).length;
  const privateCount = tabs.filter((t) => t.isPrivate).length;

  return (
    <div className="no-print fixed inset-0 z-50 bg-zinc-100 dark:bg-[#0D0D10] flex flex-col animate-ifie-pop">
      {/* Top Bar (Reference Frame 011 & 091) */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#141419]">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#202028]">
          <button
            type="button"
            onClick={() => setTabManagerFilter('normal')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              filter === 'normal'
                ? 'bg-white dark:bg-[#2D2D38] text-zinc-950 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Tab ({normalCount})
          </button>
          <button
            type="button"
            onClick={() => setTabManagerFilter('private')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              filter === 'private'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Pribadi ({privateCount})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-xs">
          <div className="flex items-center gap-2 flex-1 h-9 px-3 rounded-xl bg-zinc-100 dark:bg-[#202028] border border-zinc-200 dark:border-white/[0.07]">
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari tab terbuka..."
              className="flex-1 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none min-w-0"
            />
          </div>
          <button
            type="button"
            onClick={() => setUiOverlay('tabManagerOpen', false)}
            aria-label="Close tab manager"
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-zinc-100 dark:bg-[#202028] text-zinc-700 dark:text-zinc-200 hover:opacity-80 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Tab Cards Grid (Reference Frame 011-012) */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {filteredTabs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-12">
            <Layers className="w-10 h-10 text-zinc-400" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                {filter === 'private' ? 'Tidak ada tab pribadi' : 'Tidak ada tab cocok'}
              </p>
              <p className="text-xs text-zinc-500">
                {filter === 'private'
                  ? 'Tab pribadi mengisolasi sesi Anda dan tidak menyimpan riwayat.'
                  : 'Buat tab baru atau hapus kata pencarian tab.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {filteredTabs.map((tab) => {
              const isActive = tab.id === activeTabId;
              const internal = isInternalUrl(tab.url);
              return (
                <div
                  key={tab.id}
                  onClick={() => switchTab(tab.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      switchTab(tab.id);
                    }
                  }}
                  className={`group flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#191920] border-2 cursor-pointer transition-transform hover:-translate-y-0.5 ${
                    isActive
                      ? ''
                      : 'border-zinc-200 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/20'
                  }`}
                  style={
                    isActive
                      ? { borderColor: tab.isPrivate ? '#7C5CFF' : 'var(--ifie-accent)' }
                      : undefined
                  }
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-zinc-50 dark:bg-[#212129] border-b border-zinc-200 dark:border-white/[0.06]">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {tab.isPrivate ? (
                        <Shield className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                      ) : internal ? (
                        <IfieLogo size={14} />
                      ) : (
                        <SiteFavicon url={tab.url} explicitFavicon={tab.favicon} size={14} />
                      )}
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {tab.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                      aria-label={`Close ${tab.title}`}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:bg-zinc-200 dark:hover:bg-white/10 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Card Visual Preview Body */}
                  <div className="h-40 p-3 flex flex-col justify-between bg-zinc-100/50 dark:bg-[#14141A]">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        {!internal && (
                          <SiteFavicon url={tab.url} explicitFavicon={tab.favicon} size={20} />
                        )}
                        <div className="text-[11px] font-mono-code text-zinc-500 truncate">
                          {getDisplayHost(tab.url)}
                        </div>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-3 leading-relaxed">
                        {tab.previewSummary ||
                          tab.readerData?.description ||
                          (tab.url === 'ifie://home'
                            ? 'Halaman awal IFIE & Speed Dial'
                            : tab.url)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="text-[10px] text-zinc-500">
                        {tab.isSuspended ? 'Suspended (RAM saved)' : tab.renderMode.toUpperCase()}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePinTab(tab.id);
                          }}
                          title={tab.isPinned ? 'Unpin' : 'Pin tab'}
                          className={`w-6 h-6 rounded flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-white/10 ${
                            tab.isPinned ? 'text-[var(--ifie-accent)]' : 'text-zinc-400'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateTab(tab.id);
                          }}
                          title="Duplicate tab"
                          className="w-6 h-6 rounded flex items-center justify-center text-zinc-400 hover:bg-zinc-200 dark:hover:bg-white/10"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Bar with Centered Floating + FAB (Matching Reference Frame 011-012 & 091) */}
      <footer className="relative flex items-center justify-between gap-3 px-4 py-3 border-t border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#141419]">
        <div className="flex items-center gap-2">
          {closedTabs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                restoreClosedTab();
                setUiOverlay('tabManagerOpen', false);
              }}
              className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-[#202028] text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Buka Kembali</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => closeAllTabs(filter === 'private')}
            className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-[#202028] text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Tutup Semua</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            createTab({ isPrivate: filter === 'private' });
            setUiOverlay('tabManagerOpen', false);
          }}
          aria-label="New Tab"
          className="w-11 h-11 rounded-full text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform"
          style={{ backgroundColor: filter === 'private' ? '#7C5CFF' : 'var(--ifie-accent)' }}
        >
          <Plus className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setUiOverlay('tabManagerOpen', false)}
          className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-[#202028] text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Selesai</span>
        </button>
      </footer>
    </div>
  );
}
