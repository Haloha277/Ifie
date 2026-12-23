import { Download, ExternalLink, FileText, Film, Image, Music, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { getAndroidWebViewPlugin } from '../../engines/AndroidWebViewAdapter';
import type { DownloadCategory } from '../../types/browser';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function DownloadsPanel() {
  const downloads = useBrowserStore((s) => s.downloads);
  const settings = useBrowserStore((s) => s.settings);
  const startDownload = useBrowserStore((s) => s.startDownload);
  const removeDownload = useBrowserStore((s) => s.removeDownload);

  const [category, setCategory] = useState<DownloadCategory>('all');
  const [urlInput, setUrlInput] = useState('');

  const filtered = useMemo(() => {
    if (category === 'all') return downloads;
    return downloads.filter((d) => d.category === category);
  }, [downloads, category]);

  const handleNewDownload = (e: FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    void startDownload(urlInput.trim());
    setUrlInput('');
  };

  const renderIcon = (cat: DownloadCategory) => {
    switch (cat) {
      case 'image':
        return <Image className="w-4 h-4 text-sky-500" />;
      case 'video':
        return <Film className="w-4 h-4 text-violet-500" />;
      case 'audio':
        return <Music className="w-4 h-4 text-emerald-500" />;
      default:
        return <FileText className="w-4 h-4 text-amber-500" />;
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Downloads
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Target folder: {settings.downloadFolder} · Android Intent ready
            </p>
          </div>
        </div>

        {/* Direct Download Launcher */}
        <form onSubmit={handleNewDownload} className="flex gap-2">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste file URL to download (e.g. https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf)"
            className="flex-1 h-10 px-3.5 rounded-xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08] text-sm focus:outline-none focus:border-[var(--ifie-accent)] min-w-0"
          />
          <button
            type="submit"
            className="px-4 h-10 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
            style={{ backgroundColor: 'var(--ifie-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Download</span>
          </button>
        </form>

        {/* Category Filter Tabs (Reference Frame 043) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'image', label: 'Images' },
            { id: 'video', label: 'Video' },
            { id: 'audio', label: 'Audio' },
            { id: 'document', label: 'Documents' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id as DownloadCategory)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                category === c.id
                  ? 'text-white'
                  : 'bg-white dark:bg-[#191920] text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-white/[0.08]'
              }`}
              style={category === c.id ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
            >
              {c.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] text-center space-y-2">
            <Download className="w-8 h-8 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              No downloads in this category
            </p>
            <p className="text-xs text-zinc-500">
              Downloaded files and exported bookmarks/snapshots appear here with progress tracking.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07] rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] overflow-hidden">
            {filtered.map((item) => (
              <div key={item.id} className="px-4 py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {renderIcon(item.category)}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {item.filename}
                      </div>
                      <div className="text-xs text-zinc-500 truncate tabular-nums">
                        {formatBytes(item.receivedBytes)}
                        {item.totalBytes > 0 ? ` / ${formatBytes(item.totalBytes)}` : ''} ·{' '}
                        {item.status.toUpperCase()} ·{' '}
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.blobUrl && (
                      <a
                        href={item.blobUrl}
                        download={item.filename}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                        title="Open / Save file"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    {item.localUri && getAndroidWebViewPlugin() && (
                      <button
                        type="button"
                        onClick={() => void getAndroidWebViewPlugin()?.openDownloadedFile({ uri: item.localUri!, mimeType: item.mimeType })}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                        title="Open downloaded file"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeDownload(item.id)}
                      title="Remove from list"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {item.status === 'downloading' && (
                  <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${item.progress}%`,
                        backgroundColor: 'var(--ifie-accent)',
                      }}
                    />
                  </div>
                )}

                {item.error && (
                  <p className="text-xs text-rose-500">{item.error}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
