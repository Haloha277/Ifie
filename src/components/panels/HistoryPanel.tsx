import { Clock, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { getDisplayHost } from '../../utils/url';
import { SiteFavicon } from '../icons/SiteFavicon';

export function HistoryPanel() {
  const history = useBrowserStore((s) => s.history);
  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const deleteHistoryEntry = useBrowserStore((s) => s.deleteHistoryEntry);
  const clearHistory = useBrowserStore((s) => s.clearHistory);
  const openAiWithPrompt = useBrowserStore((s) => s.openAiWithPrompt);

  const [tab, setTab] = useState<'web' | 'ai'>('web');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter(
      (h) =>
        h.type === tab &&
        (!q || h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q)),
    );
  }, [history, tab, query]);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              History
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Private browsing sessions are never recorded here
            </p>
          </div>
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() => clearHistory(tab)}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08] text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear {tab === 'web' ? 'Web History' : 'AI Activity'}</span>
            </button>
          )}
        </div>

        {/* Segmented Web | AI Activity Switch (Reference Frame 046) */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.06] self-start">
            <button
              type="button"
              onClick={() => setTab('web')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'web'
                  ? 'bg-white dark:bg-[#272732] text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Web
            </button>
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'ai'
                  ? 'bg-white dark:bg-[#272732] text-zinc-950 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              AI Activity
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 h-10 px-3 rounded-xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08]">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${tab === 'web' ? 'browsing history' : 'AI prompts'}...`}
              className="flex-1 bg-transparent text-sm focus:outline-none min-w-0"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] text-center space-y-2">
            <Clock className="w-8 h-8 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              No {tab === 'web' ? 'browsing history' : 'AI activity'} yet
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07] rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] overflow-hidden">
            {filtered.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-white/[0.03]"
              >
                <button
                  type="button"
                  onClick={() =>
                    entry.type === 'ai'
                      ? openAiWithPrompt(entry.title)
                      : void navigateTo(entry.url)
                  }
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  {entry.type === 'ai' ? (
                    <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--ifie-accent)' }} />
                  ) : (
                    <SiteFavicon url={entry.url} explicitFavicon={entry.favicon} size={18} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {entry.title}
                    </div>
                    <div className="text-xs text-zinc-500 truncate tabular-nums">
                      {entry.type === 'web' ? getDisplayHost(entry.url) : 'IFIE AI Prompt'} ·{' '}
                      {entry.visitCount} {entry.visitCount === 1 ? 'visit' : 'visits'} ·{' '}
                      {new Date(entry.visitedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => deleteHistoryEntry(entry.id)}
                  aria-label="Delete history item"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08] shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
