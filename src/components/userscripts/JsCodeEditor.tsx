import {
  AlertTriangle,
  Info,
  Replace,
  Save,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useMemo, useRef, useState } from 'react';
import {
  parseUserscriptMetadata,
  validateUserscriptMetadata,
} from '../../services/userscriptParser';

interface JsCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  onSave: () => void;
  onCancel: () => void;
  tabSize?: 2 | 4;
  readOnly?: boolean;
  scriptTitle?: string;
}

const JS_KEYWORDS = new Set([
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'delete',
  'do',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'let',
  'new',
  'null',
  'of',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'yield',
]);

const GM_APIS = new Set([
  'GM_xmlhttpRequest',
  'GM_getValue',
  'GM_setValue',
  'GM_deleteValue',
  'GM_listValues',
  'GM_addStyle',
  'GM_log',
  'GM_notification',
  'GM_openInTab',
  'GM_getResourceURL',
  'GM_info',
  'unsafeWindow',
]);

/**
 * Pure React JSX syntax highlighter (no dangerouslySetInnerHTML).
 * Keeps editor lightweight, zero-dependency, offline-ready, and XSS-safe.
 */
function renderHighlightedLine(line: string, lineIndex: number): ReactNode {
  const trimmed = line.trimStart();

  // Userscript metadata directive line
  if (/^\/\/\s*==\/?UserScript==/i.test(trimmed)) {
    return (
      <span key={lineIndex} className="text-[#7C5CFF] font-semibold">
        {line || ' '}
      </span>
    );
  }
  const metaMatch = /^(\s*\/\/\s*)(@[a-zA-Z0-9_-]+)(.*)$/.exec(line);
  if (metaMatch) {
    return (
      <span key={lineIndex}>
        <span className="text-zinc-500">{metaMatch[1]}</span>
        <span className="text-[#FF9F0A]">{metaMatch[2]}</span>
        <span className="text-emerald-300/90">{metaMatch[3]}</span>
      </span>
    );
  }

  // Full-line comment
  if (trimmed.startsWith('//')) {
    return (
      <span key={lineIndex} className="text-zinc-500 italic">
        {line || ' '}
      </span>
    );
  }

  const tokens: ReactNode[] = [];
  const tokenRegex =
    /(\/\/.*$|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;
  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(line.slice(lastIndex, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('//')) {
      tokens.push(
        <span key={k++} className="text-zinc-500 italic">
          {tok}
        </span>,
      );
    } else if (tok.startsWith("'") || tok.startsWith('"') || tok.startsWith('`')) {
      tokens.push(
        <span key={k++} className="text-emerald-300">
          {tok}
        </span>,
      );
    } else if (/^\d/.test(tok)) {
      tokens.push(
        <span key={k++} className="text-amber-300">
          {tok}
        </span>,
      );
    } else if (GM_APIS.has(tok)) {
      tokens.push(
        <span key={k++} className="text-sky-300 font-medium">
          {tok}
        </span>,
      );
    } else if (JS_KEYWORDS.has(tok)) {
      tokens.push(
        <span key={k++} className="text-[#B49DFF]">
          {tok}
        </span>,
      );
    } else {
      tokens.push(tok);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push(line.slice(lastIndex));
  }

  return <span key={lineIndex}>{tokens.length > 0 ? tokens : ' '}</span>;
}

export function JsCodeEditor({
  value,
  onChange,
  onSave,
  onCancel,
  tabSize = 2,
  readOnly = false,
  scriptTitle,
}: JsCodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const [findOpen, setFindOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');

  const lines = useMemo(() => value.split('\n'), [value]);
  const meta = useMemo(() => parseUserscriptMetadata(value), [value]);
  const warnings = useMemo(() => validateUserscriptMetadata(value, meta), [value, meta]);

  const matchCount = useMemo(() => {
    if (!searchTerm) return 0;
    const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const found = value.match(new RegExp(escaped, 'gi'));
    return found ? found.length : 0;
  }, [value, searchTerm]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!readOnly) onSave();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setFindOpen((v) => !v);
      return;
    }
    if (e.key === 'Tab' && !readOnly) {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const indent = ' '.repeat(tabSize);
      const next = value.slice(0, start) + indent + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + indent.length;
      });
    }
  };

  const handleReplaceAll = () => {
    if (!searchTerm || readOnly) return;
    const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    onChange(value.replace(new RegExp(escaped, 'g'), replaceTerm));
  };

  return (
    <div className="flex flex-col h-full bg-[#0A0A0B] text-[#F5F5F7] rounded-xl border border-[#2A2A2E] overflow-hidden">
      {/* Editor Menu Bar (matching reference Tampermonkey editor strip) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#141418] border-b border-[#2A2A2E]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-zinc-200 truncate">
            {scriptTitle || meta.name}
          </span>
          <span className="text-xs text-zinc-500 font-mono tabular-nums whitespace-nowrap">
            v{meta.version}
          </span>
          <span className="text-xs text-zinc-600 hidden sm:inline">·</span>
          <span className="text-xs text-zinc-500 hidden sm:inline whitespace-nowrap">
            {meta.runAt}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setFindOpen((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/[0.07] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Cari / Ganti</span>
          </button>

          {!readOnly && (
            <>
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-1.5 rounded-lg text-xs text-zinc-300 bg-white/[0.05] hover:bg-white/[0.1] whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={onSave}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Find & Replace Strip */}
      {findOpen && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-[#1A1A1F] border-b border-[#2A2A2E] text-xs">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari teks..."
            className="px-2.5 py-1.5 rounded-md bg-[#0E0E12] border border-[#2E2E35] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#7C5CFF] w-44"
          />
          <span className="text-zinc-400 tabular-nums min-w-[60px]">
            {searchTerm ? `${matchCount} cocok` : ''}
          </span>
          {!readOnly && (
            <>
              <input
                type="text"
                value={replaceTerm}
                onChange={(e) => setReplaceTerm(e.target.value)}
                placeholder="Ganti dengan..."
                className="px-2.5 py-1.5 rounded-md bg-[#0E0E12] border border-[#2E2E35] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#7C5CFF] w-44"
              />
              <button
                type="button"
                onClick={handleReplaceAll}
                className="px-2.5 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Replace className="w-3 h-3" />
                <span>Ganti Semua</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setFindOpen(false)}
            aria-label="Tutup pencarian"
            className="ml-auto p-1 text-zinc-400 hover:text-zinc-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Metadata Validation Warnings (non-blocking) */}
      {warnings.length > 0 && (
        <div className="px-3 py-2 bg-[#141418] border-b border-[#2A2A2E] space-y-1.5 max-h-28 overflow-y-auto">
          {warnings.map((w) => (
            <div
              key={w.code}
              className={`flex items-start gap-2 text-[11px] leading-relaxed ${
                w.level === 'danger'
                  ? 'text-[#FF453A]'
                  : w.level === 'warning'
                    ? 'text-[#FF9F0A]'
                    : 'text-zinc-400'
              }`}
            >
              {w.level === 'danger' ? (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : w.level === 'warning' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              )}
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Main Code Area with Line Numbers + Overlay Highlight */}
      <div className="flex-1 min-h-[340px] flex overflow-hidden relative font-mono text-[13px] leading-[1.6]">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden bg-[#101014] border-r border-[#232329] py-3 pr-2.5 text-right text-zinc-600 tabular-nums"
        >
          {lines.map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>

        <div className="relative flex-1 min-w-0 overflow-hidden bg-[#0A0A0B]">
          <pre
            ref={highlightRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden p-3 m-0 whitespace-pre font-mono text-[13px] leading-[1.6] text-zinc-200"
          >
            {lines.map((line, i) => (
              <div key={i}>{renderHighlightedLine(line, i)}</div>
            ))}
          </pre>

          <textarea
            ref={textareaRef}
            value={value}
            readOnly={readOnly}
            onChange={(e) => onChange(e.target.value)}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Editor kode userscript"
            className="absolute inset-0 w-full h-full resize-none overflow-auto bg-transparent p-3 m-0 font-mono text-[13px] leading-[1.6] text-transparent caret-white focus:outline-none whitespace-pre selection:bg-[#7C5CFF]/35"
          />
        </div>
      </div>

      {/* Bottom Status Strip (matching reference editor footer) */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#141418] border-t border-[#2A2A2E] text-[11px] text-zinc-400 font-mono tabular-nums">
        <div className="flex items-center gap-3">
          <span>JavaScript</span>
          <span>Baris: {lines.length}</span>
          <span>Grant: {meta.grants.join(', ')}</span>
        </div>
        <div className="flex items-center gap-3">
          <span>Tab Size: {tabSize}</span>
          <span>Ctrl+S Simpan</span>
        </div>
      </div>
    </div>
  );
}
