import {
  Bookmark,
  Bot,
  Clock,
  Download,
  ExternalLink,
  FileArchive,
  Plus,
  Puzzle,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { fetchVpnStatus, type VpnStatusSnapshot } from '../../services/vpnBridge';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { getDisplayHost, SEARCH_ENGINES } from '../../utils/url';
import { IfieLogo } from '../icons/IfieLogo';
import { SiteFavicon } from '../icons/SiteFavicon';

interface FeedArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  category: 'tech' | 'reference' | 'news';
  summary?: string;
  publishedAt: number;
}

export function HomePage({ isPrivateTab }: { isPrivateTab: boolean }) {
  const settings = useBrowserStore((s) => s.settings);
  const bookmarks = useBrowserStore((s) => s.bookmarks);
  const history = useBrowserStore((s) => s.history);
  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const createTab = useBrowserStore((s) => s.createTab);
  const addBookmark = useBrowserStore((s) => s.addBookmark);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);

  const [query, setQuery] = useState('');
  const [feedFilter, setFeedFilter] = useState<'all' | 'tech' | 'reference' | 'recent'>('all');
  const [feedItems, setFeedItems] = useState<FeedArticle[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [vpnStatus, setVpnStatus] = useState<VpnStatusSnapshot | null>(null);

  const [addDialOpen, setAddDialOpen] = useState(false);
  const [newDialTitle, setNewDialTitle] = useState('');
  const [newDialUrl, setNewDialUrl] = useState('');

  useEffect(() => {
    let active = true;
    setFeedLoading(true);
    fetch('/api/browser/feed')
      .then((r) => r.json())
      .then((json: { ok?: boolean; items?: FeedArticle[] }) => {
        if (active && json.ok && Array.isArray(json.items)) {
          setFeedItems(json.items);
        }
      })
      .catch(() => {
        // Silent fallback
      })
      .finally(() => {
        if (active) setFeedLoading(false);
      });

    void fetchVpnStatus()
      .then((s) => {
        if (active) setVpnStatus(s);
      })
      .catch(() => {
        // Ignore
      });

    return () => {
      active = false;
    };
  }, [settings.vpnGuardEnabled]);

  const speedDials = useMemo(
    () => bookmarks.filter((b) => b.isFavorite).slice(0, 11),
    [bookmarks],
  );

  const recentWeb = useMemo(
    () => history.filter((h) => h.type === 'web').slice(0, 6),
    [history],
  );

  const filteredFeed = useMemo(() => {
    if (feedFilter === 'recent') return [];
    if (feedFilter === 'all') return feedItems;
    return feedItems.filter((p) => p.category === feedFilter);
  }, [feedFilter, feedItems]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    void navigateTo(query);
    setQuery('');
  };

  const handleAddDial = (e: FormEvent) => {
    e.preventDefault();
    if (!newDialUrl.trim()) return;
    const url = /^https?:\/\//i.test(newDialUrl.trim())
      ? newDialUrl.trim()
      : `https://${newDialUrl.trim()}`;
    addBookmark({
      title: newDialTitle.trim() || getDisplayHost(url),
      url,
      folder: 'Speed Dial',
      isFavorite: true,
    });
    setNewDialTitle('');
    setNewDialUrl('');
    setAddDialOpen(false);
  };

  const engineInfo = SEARCH_ENGINES[settings.searchEngine] || SEARCH_ENGINES.google;

  return (
    <div
      className={`h-full overflow-y-auto px-4 pt-4 pb-8 md:py-10 ifie-wallpaper-${
        isPrivateTab ? 'obsidian' : settings.wallpaper
      }`}
    >
      <div className="max-w-4xl mx-auto space-y-7">
        {/* Top Utility Strip (Matches Reference Frames 002 & 082) */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => void navigateTo('ifie://vpn')}
            className={`h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
              vpnStatus?.connected
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                : 'bg-white/70 dark:bg-white/[0.06] border-zinc-200 dark:border-white/[0.08] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{vpnStatus?.connected ? `VPN · ${vpnStatus.exitLocation || 'ON'}` : 'VPN Off'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void navigateTo('ifie://settings')}
              aria-label="Open appearance and settings"
              className="w-8 h-8 rounded-full flex items-center justify-center bg-white/70 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.08] text-zinc-600 dark:text-zinc-300 hover:opacity-90"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Centered Brand Anchor + Search Bar (Reference Frame 002) */}
        <div className="flex flex-col items-center text-center space-y-5">
          <div className="flex items-center gap-2.5">
            <IfieLogo size={38} />
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              IFIE
            </h1>
          </div>

          {isPrivateTab && (
            <p className="text-xs text-violet-500 dark:text-violet-300 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>Private Session · History and AI chats here are never saved</span>
            </p>
          )}

          {/* Pill Search Box (Reference Frame 002) */}
          <form onSubmit={handleSearch} className="w-full max-w-xl space-y-3">
            <div className="flex items-center gap-2.5 h-12 px-4 rounded-full bg-white/95 dark:bg-[#1E1E26]/95 border border-zinc-200 dark:border-white/[0.1] shadow-md focus-within:border-[var(--ifie-accent)] focus-within:ring-2 focus-within:ring-[var(--ifie-accent)]/20 transition-all">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Cari atau tanyakan apa saja (${engineInfo.name})`}
                className="flex-1 bg-transparent text-sm md:text-[15px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none min-w-0"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setUiOverlay('aiDrawerOpen', true)}
                title="Ask IFIE AI"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors shrink-0"
              >
                <Sparkles className="w-4 h-4" style={{ color: 'var(--ifie-accent)' }} />
              </button>
            </div>

            {/* Mode AI & Pribadi Buttons (Reference Frame 002 exact pairing) */}
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setUiOverlay('aiDrawerOpen', true)}
                className="h-9 px-4 rounded-full bg-white/85 dark:bg-[#22222B]/90 border border-zinc-200 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/20 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--ifie-accent)' }} />
                <span>Mode AI</span>
              </button>

              <button
                type="button"
                onClick={() => createTab({ isPrivate: !isPrivateTab })}
                className="h-9 px-4 rounded-full bg-white/85 dark:bg-[#22222B]/90 border border-zinc-200 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/20 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Shield className="w-3.5 h-3.5 text-violet-500" />
                <span>{isPrivateTab ? 'Mode Normal' : 'Pribadi'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Speed Dial Grid with REAL Website Favicons (Reference Frame 002) */}
        <section aria-label="Speed Dial">
          <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-8 gap-2 sm:gap-3">
            {speedDials.map((dial) => (
              <button
                key={dial.id}
                type="button"
                onClick={() => void navigateTo(dial.url)}
                className="group flex flex-col items-center gap-1.5 p-1.5 rounded-2xl hover:bg-white/60 dark:hover:bg-white/[0.05] transition-colors"
              >
                <span className="w-13 h-13 rounded-2xl bg-white dark:bg-[#22222B] border border-zinc-200/80 dark:border-white/[0.09] flex items-center justify-center shadow-sm group-hover:-translate-y-0.5 transition-transform">
                  <SiteFavicon
                    url={dial.url}
                    explicitFavicon={dial.favicon}
                    alt={dial.title}
                    size={30}
                  />
                </span>
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 truncate max-w-full">
                  {dial.title}
                </span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setAddDialOpen(true)}
              className="group flex flex-col items-center gap-1.5 p-1.5 rounded-2xl hover:bg-white/60 dark:hover:bg-white/[0.05] transition-colors"
            >
              <span className="w-13 h-13 rounded-2xl bg-zinc-200/60 dark:bg-white/[0.06] border border-dashed border-zinc-300 dark:border-white/20 flex items-center justify-center text-zinc-500 dark:text-zinc-400 group-hover:border-zinc-400 dark:group-hover:border-white/40 transition-colors">
                <Plus className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Tambah
              </span>
            </button>
          </div>
        </section>

        {/* Browser Modules Quick Strip */}
        <section aria-label="Browser Workspace" className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {[
            { label: 'Bookmark', icon: Bookmark, route: 'ifie://bookmarks' },
            { label: 'Riwayat', icon: Clock, route: 'ifie://history' },
            { label: 'Unduhan', icon: Download, route: 'ifie://downloads' },
            { label: 'Offline', icon: FileArchive, route: 'ifie://offline' },
            { label: 'Ekstensi', icon: Puzzle, route: 'ifie://extensions' },
            { label: 'VPN', icon: ShieldCheck, route: 'ifie://vpn' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => void navigateTo(item.route)}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/80 dark:bg-[#1A1A22]/90 border border-zinc-200/80 dark:border-white/[0.07] hover:border-zinc-300 dark:hover:border-white/[0.16] text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors whitespace-nowrap"
              >
                <Icon className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </section>

        {/* Discover Feed (Reference Frames 003-005) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-[#1A1A22] border border-zinc-200 dark:border-white/[0.06]">
              {[
                { id: 'all', label: 'Untukmu' },
                { id: 'tech', label: 'Teknologi' },
                { id: 'reference', label: 'Referensi' },
                { id: 'recent', label: 'Terbaru' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedFilter(tab.id as typeof feedFilter)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    feedFilter === tab.id
                      ? 'bg-white dark:bg-[#282834] text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setUiOverlay('automationDrawerOpen', true)}
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1.5"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Automation</span>
            </button>
          </div>

          {feedFilter === 'recent' ? (
            recentWeb.length === 0 ? (
              <div className="p-8 rounded-2xl border border-zinc-200 dark:border-white/[0.07] bg-white/70 dark:bg-[#17171D] text-center text-sm text-zinc-500">
                Belum ada riwayat terbaru. Buka salah satu Speed Dial di atas untuk mulai menjelajah.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {recentWeb.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => void navigateTo(entry.url)}
                    className="flex items-start gap-3 p-4 rounded-2xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.07] hover:border-zinc-300 dark:hover:border-white/[0.15] text-left transition-colors"
                  >
                    <SiteFavicon url={entry.url} explicitFavicon={entry.favicon} size={20} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {entry.title}
                      </div>
                      <div className="text-xs text-zinc-500 truncate mt-0.5">
                        {getDisplayHost(entry.url)} · {new Date(entry.visitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : feedLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-2xl bg-white/60 dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.06] animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredFeed.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => void navigateTo(article.url)}
                  className="group flex flex-col justify-between p-4 rounded-2xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.07] hover:border-zinc-300 dark:hover:border-white/[0.15] text-left transition-all hover:-translate-y-0.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <SiteFavicon url={article.url} size={16} />
                      <span className="text-[11px] font-medium text-zinc-500 truncate">
                        {article.source}
                      </span>
                      <ExternalLink className="w-3 h-3 text-zinc-400 opacity-0 group-hover:opacity-100 ml-auto transition-opacity shrink-0" />
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-snug">
                      {article.title}
                    </h3>
                  </div>
                  <div className="mt-3 text-[11px] text-zinc-400 tabular-nums">
                    {new Date(article.publishedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Add Speed Dial Modal */}
      {addDialOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setAddDialOpen(false)}
        >
          <form
            onSubmit={handleAddDial}
            onClick={(e) => e.stopPropagation()}
            className="animate-ifie-pop w-full max-w-sm rounded-2xl bg-white dark:bg-[#1B1B22] border border-zinc-200 dark:border-white/[0.1] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Tambah Pintasan Speed Dial
              </h2>
              <button
                type="button"
                onClick={() => setAddDialOpen(false)}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Nama Situs
                </label>
                <input
                  type="text"
                  value={newDialTitle}
                  onChange={(e) => setNewDialTitle(e.target.value)}
                  placeholder="Contoh: YouTube"
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm focus:outline-none focus:border-[var(--ifie-accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Alamat URL
                </label>
                <input
                  type="text"
                  required
                  value={newDialUrl}
                  onChange={(e) => setNewDialUrl(e.target.value)}
                  placeholder="https://youtube.com"
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm focus:outline-none focus:border-[var(--ifie-accent)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddDialOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--ifie-accent)' }}
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
