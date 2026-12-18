import { Bookmark, Download, Edit2, Folder, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { getDisplayHost } from '../../utils/url';
import { SiteFavicon } from '../icons/SiteFavicon';

export function BookmarksPanel() {
  const bookmarks = useBrowserStore((s) => s.bookmarks);
  const editingBookmark = useBrowserStore((s) => s.editingBookmark);
  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const addBookmark = useBrowserStore((s) => s.addBookmark);
  const updateBookmark = useBrowserStore((s) => s.updateBookmark);
  const removeBookmark = useBrowserStore((s) => s.removeBookmark);
  const setEditingBookmark = useBrowserStore((s) => s.setEditingBookmark);
  const saveGeneratedFileDownload = useBrowserStore((s) => s.saveGeneratedFileDownload);

  const [query, setQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [folder, setFolder] = useState('Bookmarks');
  const [isFavorite, setIsFavorite] = useState(false);

  const folders = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const bm of bookmarks) {
      if (bm.folder) set.add(bm.folder);
    }
    return Array.from(set);
  }, [bookmarks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookmarks.filter((b) => {
      const folderOk = selectedFolder === 'All' || b.folder === selectedFolder;
      const queryOk =
        !q || b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q);
      return folderOk && queryOk;
    });
  }, [bookmarks, selectedFolder, query]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const cleanUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    addBookmark({
      title: title.trim() || getDisplayHost(cleanUrl),
      url: cleanUrl,
      folder: folder.trim() || 'Bookmarks',
      isFavorite,
    });
    setTitle('');
    setUrl('');
    setFolder('Bookmarks');
    setIsFavorite(false);
    setAddOpen(false);
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editingBookmark) return;
    updateBookmark(editingBookmark.id, {
      title: editingBookmark.title,
      url: editingBookmark.url,
      folder: editingBookmark.folder,
      isFavorite: editingBookmark.isFavorite,
    });
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Bookmarks
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
              {bookmarks.length} saved bookmarks across {Math.max(1, folders.length - 1)} folders
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                saveGeneratedFileDownload(
                  'ifie-bookmarks.json',
                  JSON.stringify(bookmarks, null, 2),
                  'application/json',
                )
              }
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08] text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--ifie-accent)' }}
            >
              <Plus className="w-4 h-4" />
              <span>Add Bookmark</span>
            </button>
          </div>
        </div>

        {/* Search + Folder Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex items-center gap-2 flex-1 h-10 px-3 rounded-xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08]">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bookmarks by title or URL..."
              className="flex-1 bg-transparent text-sm focus:outline-none min-w-0"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {folders.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setSelectedFolder(f)}
                className={`px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedFolder === f
                    ? 'text-white'
                    : 'bg-white dark:bg-[#191920] text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-white/[0.08]'
                }`}
                style={selectedFolder === f ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Bookmarks List */}
        {filtered.length === 0 ? (
          <div className="p-10 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] text-center space-y-2">
            <Bookmark className="w-8 h-8 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              No bookmarks found
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07] rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#17171D] overflow-hidden">
            {filtered.map((bm) => (
              <div
                key={bm.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-white/[0.03]"
              >
                <button
                  type="button"
                  onClick={() => void navigateTo(bm.url)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  <SiteFavicon url={bm.url} explicitFavicon={bm.favicon} size={20} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {bm.title}
                    </div>
                    <div className="text-xs text-zinc-500 truncate">
                      {getDisplayHost(bm.url)} · {bm.folder}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateBookmark(bm.id, { isFavorite: !bm.isFavorite })}
                    title={bm.isFavorite ? 'Remove from Speed Dial' : 'Pin to Speed Dial'}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                  >
                    <Star
                      className="w-4 h-4"
                      fill={bm.isFavorite ? 'var(--ifie-accent)' : 'none'}
                      style={bm.isFavorite ? { color: 'var(--ifie-accent)' } : undefined}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBookmark(bm)}
                    title="Edit bookmark"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBookmark(bm.id)}
                    title="Delete bookmark"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Bookmark Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAdd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1B1B22] border border-zinc-200 dark:border-white/[0.1] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Add Bookmark</h2>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm"
              />
              <input
                type="text"
                required
                placeholder="https://example.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm"
              />
              <div className="flex items-center gap-2">
                <Folder className="w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Folder"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={isFavorite}
                  onChange={(e) => setIsFavorite(e.target.checked)}
                />
                <span>Pin to Speed Dial Favorites</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--ifie-accent)' }}
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Bookmark Modal (Reference Frame 149-150) */}
      {editingBookmark && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditingBookmark(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1B1B22] border border-zinc-200 dark:border-white/[0.1] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Edit Bookmark</h2>
              <button type="button" onClick={() => setEditingBookmark(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Name</label>
                <input
                  type="text"
                  value={editingBookmark.title}
                  onChange={(e) =>
                    setEditingBookmark({ ...editingBookmark, title: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Address</label>
                <input
                  type="text"
                  value={editingBookmark.url}
                  onChange={(e) =>
                    setEditingBookmark({ ...editingBookmark, url: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Parent Folder</label>
                <input
                  type="text"
                  value={editingBookmark.folder}
                  onChange={(e) =>
                    setEditingBookmark({ ...editingBookmark, folder: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#23232C] border border-zinc-200 dark:border-white/[0.08] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBookmark(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--ifie-accent)' }}
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
