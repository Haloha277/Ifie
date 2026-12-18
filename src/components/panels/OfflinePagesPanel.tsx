import { BookOpen, FileArchive, Trash2 } from 'lucide-react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { getDisplayHost } from '../../utils/url';

export function OfflinePagesPanel() {
  const offlinePages = useBrowserStore((s) => s.offlinePages);
  const openOfflinePage = useBrowserStore((s) => s.openOfflinePage);
  const removeOfflinePage = useBrowserStore((s) => s.removeOfflinePage);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Offline Pages
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {offlinePages.length} saved local snapshots available without internet
          </p>
        </div>

        {offlinePages.length === 0 ? (
          <div className="p-10 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] text-center space-y-2">
            <FileArchive className="w-8 h-8 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              No offline pages saved
            </p>
            <p className="text-xs text-zinc-500">
              Open any website and select "Save page offline" in the page menu or Reader toolbar.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07] rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] overflow-hidden">
            {offlinePages.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.03]"
              >
                <button
                  type="button"
                  onClick={() => openOfflinePage(item)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--ifie-accent)' }} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-zinc-500 truncate tabular-nums">
                      {getDisplayHost(item.url)} · {item.wordCount} words · Saved{' '}
                      {new Date(item.savedAt).toLocaleDateString()}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeOfflinePage(item.id)}
                  title="Delete offline snapshot"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
