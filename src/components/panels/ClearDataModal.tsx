import { Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';

export function ClearDataModal() {
  const open = useBrowserStore((s) => s.clearDataModalOpen);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const clearBrowsingData = useBrowserStore((s) => s.clearBrowsingData);

  const [history, setHistory] = useState(true);
  const [tabs, setTabs] = useState(false);
  const [aiActivity, setAiActivity] = useState(false);
  const [cookiesAndCache, setCookiesAndCache] = useState(true);
  const [downloads, setDownloads] = useState(false);
  const [offlinePages, setOfflinePages] = useState(false);

  if (!open) return null;

  const items = [
    { key: 'history', label: 'Browsing history', checked: history, set: setHistory },
    { key: 'tabs', label: 'Close all open tabs', checked: tabs, set: setTabs },
    { key: 'ai', label: 'AI Assistant activity & chat', checked: aiActivity, set: setAiActivity },
    {
      key: 'cookies',
      label: 'Cached snapshots & site session data',
      checked: cookiesAndCache,
      set: setCookiesAndCache,
    },
    { key: 'downloads', label: 'Download list records', checked: downloads, set: setDownloads },
    { key: 'offline', label: 'Saved offline pages', checked: offlinePages, set: setOfflinePages },
  ];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={() => setUiOverlay('clearDataModalOpen', false)}
    >
      <div
        role="dialog"
        aria-label="Clear browsing data"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.1] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trash2 className="w-4 h-4 text-rose-500" />
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Clear Browsing Data
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setUiOverlay('clearDataModalOpen', false)}
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {items.map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-zinc-100/80 dark:bg-[#22222A] cursor-pointer"
            >
              <span className="text-sm text-zinc-800 dark:text-zinc-200">{item.label}</span>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.set(e.target.checked)}
                className="w-4 h-4 accent-[var(--ifie-accent)]"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setUiOverlay('clearDataModalOpen', false)}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              void clearBrowsingData({
                history,
                tabs,
                aiActivity,
                cookiesAndCache,
                downloads,
                offlinePages,
              })
            }
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500"
          >
            Clear Selected Data
          </button>
        </div>
      </div>
    </div>
  );
}
