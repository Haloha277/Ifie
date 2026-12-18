import { ArrowUpLeft, Clipboard, Search, Sparkles, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { getDisplayHost, SEARCH_ENGINES } from '../../utils/url';
import { SiteFavicon } from '../icons/SiteFavicon';

export function SearchOverlay() {
  const open = useBrowserStore((s) => s.searchOverlayOpen);
  const settings = useBrowserStore((s) => s.settings);
  const bookmarks = useBrowserStore((s) => s.bookmarks);
  const history = useBrowserStore((s) => s.history);
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);

  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const openAiWithPrompt = useBrowserStore((s) => s.openAiWithPrompt);
  const showToast = useBrowserStore((s) => s.showToast);
  const updateSettings = useBrowserStore((s) => s.updateSettings);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [input, setInput] = useState('');
  const [clipboardText, setClipboardText] = useState<string | null>(null);
  const fieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setInput(activeTab.url === 'ifie://home' ? '' : activeTab.url);
      window.setTimeout(() => fieldRef.current?.focus(), 40);
    }
  }, [open, activeTab.url]);

  const suggestions = useMemo(() => {
    const q = input.trim().toLowerCase();
    const combined = [
      ...bookmarks.map((b) => ({ title: b.title, url: b.url, favicon: b.favicon, source: 'Bookmark' })),
      ...history
        .filter((h) => h.type === 'web')
        .map((h) => ({ title: h.title, url: h.url, favicon: h.favicon, source: 'History' })),
    ];

    const seen = new Set<string>();
    const results: Array<{ title: string; url: string; favicon?: string; source: string }> = [];
    for (const item of combined) {
      if (seen.has(item.url)) continue;
      if (!q || item.title.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)) {
        seen.add(item.url);
        results.push(item);
      }
      if (results.length >= 10) break;
    }
    return results;
  }, [input, bookmarks, history]);

  if (!open) return null;

  const close = () => setUiOverlay('searchOverlayOpen', false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    void navigateTo(input);
  };

  const handleReadClipboard = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt.trim()) {
        setClipboardText(txt.trim());
        setInput(txt.trim());
      } else {
        showToast('Clipboard kosong');
      }
    } catch {
      showToast('Akses clipboard memerlukan izin browser');
    }
  };

  const engine = SEARCH_ENGINES[settings.searchEngine] || SEARCH_ENGINES.google;

  return (
    <div className="no-print fixed inset-0 z-[65] bg-white dark:bg-[#0F0F12] flex flex-col animate-ifie-pop">
      {/* Top Engine + AI Switcher Bar (Reference Frame 007 & 095) */}
      <div className="flex items-center justify-between gap-2 px-3 pt-[max(12px,env(safe-area-inset-top,0px))] pb-2">
        <div className="flex items-center gap-2">
          <label className="px-2.5 h-11 rounded-lg bg-zinc-100 dark:bg-[#1E1E25] text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
            <SiteFavicon url={engine.homeUrl} size={14} />
            <select aria-label="Pilih search engine" value={settings.searchEngine} onChange={(event) => updateSettings({ searchEngine: event.target.value as typeof settings.searchEngine })} className="max-w-[112px] bg-transparent outline-none">
              {Object.entries(SEARCH_ENGINES).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
            </select>
          </label>
          <button
            type="button"
            onClick={() => openAiWithPrompt(input.trim())}
            className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-[#1E1E25] text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--ifie-accent)' }} />
            <span>Tanya AI</span>
          </button>
        </div>

        <button
          type="button"
          onClick={close}
          aria-label="Close search"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="px-3 pb-3 border-b border-zinc-200 dark:border-white/[0.07]">
        <div className="flex items-center gap-2 h-11 px-3.5 rounded-2xl bg-zinc-100 dark:bg-[#1D1D24] border border-[var(--ifie-accent)]">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={fieldRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Cari atau masukkan alamat situs..."
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none min-w-0"
          />
          {input && (
            <button
              type="button"
              onClick={() => setInput('')}
              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            className="px-3 py-1 rounded-xl text-xs font-semibold text-white shrink-0"
            style={{ backgroundColor: 'var(--ifie-accent)' }}
          >
            Buka
          </button>
        </div>
      </form>

      {/* Clipboard Helper + Quick Real-Icon Speed Dials + Suggestions */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <button
          type="button"
          onClick={() => void handleReadClipboard()}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-zinc-100/80 dark:bg-[#1A1A21] text-xs text-zinc-700 dark:text-zinc-300"
        >
          <span className="flex items-center gap-2 truncate">
            <Clipboard className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <span className="truncate">
              {clipboardText ? `Teks disalin: ${clipboardText}` : 'Tempel teks atau tautan dari clipboard'}
            </span>
          </span>
        </button>

        {/* Quick Bookmarks Strip with Real Website Icons */}
        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          {bookmarks.slice(0, 8).map((bm) => (
            <button
              key={bm.id}
              type="button"
              onClick={() => void navigateTo(bm.url)}
              className="flex flex-col items-center gap-1.5 min-w-[60px]"
            >
              <span className="w-11 h-11 rounded-2xl bg-zinc-100 dark:bg-[#1E1E26] border border-zinc-200/70 dark:border-white/[0.08] flex items-center justify-center">
                <SiteFavicon url={bm.url} explicitFavicon={bm.favicon} size={24} />
              </span>
              <span className="text-[11px] text-zinc-600 dark:text-zinc-400 truncate max-w-[64px]">
                {bm.title}
              </span>
            </button>
          ))}
        </div>

        {/* Autocomplete List */}
        <div className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
          {suggestions.map((item) => (
            <div key={item.url} className="flex items-center gap-2 py-2.5">
              <button
                type="button"
                onClick={() => void navigateTo(item.url)}
                className="flex items-center gap-3 flex-1 min-w-0 text-left"
              >
                <SiteFavicon url={item.url} explicitFavicon={item.favicon} size={20} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-zinc-900 dark:text-zinc-100 truncate">
                    {item.title}
                  </div>
                  <div className="text-xs text-zinc-500 truncate">
                    {getDisplayHost(item.url)} · {item.source}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setInput(item.url)}
                aria-label="Fill search bar"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <ArrowUpLeft className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
