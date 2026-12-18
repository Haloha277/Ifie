import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useBrowserStore } from '../../stores/useBrowserStore';

interface FindInPageBarProps {
  matchCount: number;
  activeMatch: number;
  onPrev: () => void;
  onNext: () => void;
}

export function FindInPageBar({ matchCount, activeMatch, onPrev, onNext }: FindInPageBarProps) {
  const open = useBrowserStore((s) => s.findInPageOpen);
  const findQuery = useBrowserStore((s) => s.findQuery);
  const setFindQuery = useBrowserStore((s) => s.setFindQuery);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);

  if (!open) return null;

  return (
    <div className="no-print flex items-center gap-2 px-3 py-2 bg-white dark:bg-[#191920] border-b border-zinc-200 dark:border-white/[0.08]">
      <Search className="w-4 h-4 text-zinc-400 shrink-0" />
      <input
        type="text"
        autoFocus
        value={findQuery}
        onChange={(e) => setFindQuery(e.target.value)}
        placeholder="Find in page..."
        className="flex-1 min-w-0 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none"
      />
      <span className="text-xs text-zinc-500 tabular-nums shrink-0">
        {findQuery ? `${matchCount > 0 ? activeMatch + 1 : 0}/${matchCount}` : '0/0'}
      </span>
      <button
        type="button"
        onClick={onPrev}
        disabled={matchCount === 0}
        aria-label="Previous match"
        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-30"
      >
        <ChevronUp className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={matchCount === 0}
        aria-label="Next match"
        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-30"
      >
        <ChevronDown className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => {
          setFindQuery('');
          setUiOverlay('findInPageOpen', false);
        }}
        aria-label="Close find in page"
        className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
