import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileUp,
  Globe,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { type DragEvent, useRef, useState } from 'react';
import {
  hasDangerousGrants,
  validateUserscriptMetadata,
} from '../../services/userscriptParser';
import { useUserscriptStore } from '../../stores/useUserscriptStore';

interface ImportUserscriptModalProps {
  onInstalled: (name: string) => void;
}

export function ImportUserscriptModal({ onInstalled }: ImportUserscriptModalProps) {
  const open = useUserscriptStore((s) => s.importModalOpen);
  const pendingImport = useUserscriptStore((s) => s.pendingImport);
  const setImportModalOpen = useUserscriptStore((s) => s.setImportModalOpen);
  const stageImportFromText = useUserscriptStore((s) => s.stageImportFromText);
  const stageImportFromUrl = useUserscriptStore((s) => s.stageImportFromUrl);
  const confirmPendingImport = useUserscriptStore((s) => s.confirmPendingImport);
  const cancelPendingImport = useUserscriptStore((s) => s.cancelPendingImport);
  const importFromJsonBundle = useUserscriptStore((s) => s.importFromJsonBundle);

  const [tab, setTab] = useState<'file' | 'code' | 'url'>('file');
  const [codeInput, setCodeInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enableOnInstall, setEnableOnInstall] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const closeAll = () => {
    setError(null);
    cancelPendingImport();
    setImportModalOpen(false);
  };

  const handleFileObject = async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const res = importFromJsonBundle(text);
        if (res.error) {
          setError(res.error);
          return;
        }
        onInstalled(`${res.imported} script dari backup JSON`);
        closeAll();
        return;
      }
      stageImportFromText(text, 'imported', file.name);
      setEnableOnInstall(false);
    } catch {
      setError('Gagal membaca file yang dipilih.');
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileObject(file);
  };

  const handleStageCode = () => {
    if (!codeInput.trim()) {
      setError('Tempel kode userscript terlebih dahulu.');
      return;
    }
    setError(null);
    stageImportFromText(codeInput, 'manual');
    setEnableOnInstall(false);
  };

  const handleFetchUrl = async () => {
    if (!urlInput.trim()) {
      setError('Masukkan URL file .user.js yang valid.');
      return;
    }
    setError(null);
    setFetching(true);
    try {
      await stageImportFromUrl(urlInput.trim());
      setEnableOnInstall(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil script dari URL.');
    } finally {
      setFetching(false);
    }
  };

  // Permission & source review stage BEFORE installing (strict security model)
  if (pendingImport) {
    const warnings = validateUserscriptMetadata(
      pendingImport.sourceCode,
      pendingImport.metadata,
    );
    const dangerous = hasDangerousGrants(pendingImport.metadata);

    return (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
        onClick={closeAll}
      >
        <div
          role="dialog"
          aria-label="Review izin userscript sebelum instal"
          onClick={(e) => e.stopPropagation()}
          className="animate-ifie-pop w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#141418] border border-[#2A2A2E] shadow-2xl overflow-hidden text-[#F5F5F7]"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#2A2A2E]">
            <div>
              <h2 className="text-base font-semibold">Review Userscript Sebelum Instal</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Periksa metadata, pola URL, dan izin akses (@grant) sebelum menyetujui instalasi.
              </p>
            </div>
            <button
              type="button"
              onClick={closeAll}
              aria-label="Tutup"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-4 border-b border-[#2A2A2E]">
              <div>
                <div className="text-zinc-500">Nama</div>
                <div className="font-semibold text-zinc-100 mt-0.5 truncate">
                  {pendingImport.metadata.name}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Versi</div>
                <div className="font-mono text-zinc-200 mt-0.5 tabular-nums">
                  {pendingImport.metadata.version}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Author</div>
                <div className="text-zinc-200 mt-0.5 truncate">
                  {pendingImport.metadata.author}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Run-At</div>
                <div className="font-mono text-zinc-200 mt-0.5">
                  {pendingImport.metadata.runAt}
                </div>
              </div>
            </div>

            {pendingImport.metadata.description && (
              <p className="text-zinc-300 leading-relaxed">{pendingImport.metadata.description}</p>
            )}

            <div className="space-y-2">
              <div className="text-zinc-400 font-medium">Pola Situs (@match / @include)</div>
              <div className="font-mono text-[11px] bg-[#0C0C0F] border border-[#24242B] rounded-lg p-3 space-y-1 text-zinc-300">
                {[...pendingImport.metadata.matches, ...pendingImport.metadata.includes].length >
                0 ? (
                  [...pendingImport.metadata.matches, ...pendingImport.metadata.includes].map(
                    (m, i) => <div key={i}>{m}</div>,
                  )
                ) : (
                  <div className="text-[#FF9F0A]">Tidak ada @match/@include</div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-zinc-400 font-medium">Izin (@grant)</div>
              <div className="font-mono text-[11px] text-zinc-200">
                {pendingImport.metadata.grants.join(' · ')}
              </div>
            </div>

            {warnings.length > 0 && (
              <div className="space-y-2 p-3 rounded-xl bg-[#1C1A16] border border-[#FF9F0A]/30">
                {warnings.map((w) => (
                  <div
                    key={w.code}
                    className={`flex items-start gap-2 ${
                      w.level === 'danger' ? 'text-[#FF453A]' : 'text-[#FF9F0A]'
                    }`}
                  >
                    {w.level === 'danger' ? (
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{w.message}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-zinc-400 font-medium">Pratinjau Sumber Kode</div>
              <pre className="max-h-56 overflow-auto p-3 rounded-xl bg-[#0A0A0B] border border-[#24242B] font-mono text-[11px] text-zinc-300 leading-relaxed">
                {pendingImport.sourceCode}
              </pre>
            </div>

            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableOnInstall}
                onChange={(e) => setEnableOnInstall(e.target.checked)}
                className="accent-[#7C5CFF]"
              />
              <span className="text-zinc-300">
                Langsung aktifkan setelah instal{' '}
                {dangerous ? '(hati-hati: memiliki izin sensitif)' : ''}
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#2A2A2E] bg-[#101014]">
            <button
              type="button"
              onClick={cancelPendingImport}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={() => {
                const installed = confirmPendingImport(enableOnInstall);
                if (installed) onInstalled(installed.name);
              }}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5] inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Konfirmasi & Instal</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onClick={closeAll}
    >
      <div
        role="dialog"
        aria-label="Import Userscript"
        onClick={(e) => e.stopPropagation()}
        className="animate-ifie-pop w-full max-w-lg rounded-2xl bg-[#141418] border border-[#2A2A2E] shadow-2xl overflow-hidden text-[#F5F5F7]"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2A2A2E]">
          <div>
            <h2 className="text-base font-semibold">Import Userscript</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Pilih file (.user.js / .json), tempel kode, atau ambil dari URL.
            </p>
          </div>
          <button
            type="button"
            onClick={closeAll}
            aria-label="Tutup modal import"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Segmented tabs matching attached reference modal */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0D0D11] border border-[#24242B]">
            <button
              type="button"
              onClick={() => {
                setTab('file');
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'file'
                  ? 'bg-[#7C5CFF] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('code');
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'code'
                  ? 'bg-[#7C5CFF] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Code</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('url');
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'url'
                  ? 'bg-[#7C5CFF] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>URL</span>
            </button>
          </div>

          {tab === 'file' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-3 p-8 rounded-xl border border-dashed transition-colors ${
                dragging
                  ? 'border-[#7C5CFF] bg-[#7C5CFF]/10'
                  : 'border-[#33333D] bg-[#0D0D11]'
              }`}
            >
              <Upload className="w-7 h-7 text-zinc-400" />
              <div className="text-center space-y-1">
                <p className="text-xs text-zinc-200 font-medium">
                  Seret dan lepas file di sini
                </p>
                <p className="text-[11px] text-zinc-500">
                  Mendukung .user.js, .js, atau backup .json IFIE
                </p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".js,.user.js,.json,text/javascript,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileObject(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-[#25252E] hover:bg-[#2F2F3B] text-zinc-100"
              >
                Pilih File
              </button>
            </div>
          )}

          {tab === 'code' && (
            <div className="space-y-3">
              <textarea
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                rows={9}
                placeholder="// ==UserScript==&#10;// @name Example Script&#10;// @match https://example.com/*&#10;// ==/UserScript=="
                className="w-full p-3 rounded-xl bg-[#0A0A0B] border border-[#2A2A2E] font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#7C5CFF]"
              />
            </div>
          )}

          {tab === 'url' && (
            <div className="space-y-2.5">
              <label className="text-xs text-zinc-400 block">
                URL Script (.user.js / raw CDN HTTPS)
              </label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/script.user.js"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0A0A0B] border border-[#2A2A2E] text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#7C5CFF]"
              />
              <p className="text-[11px] text-zinc-500">
                Kode sumber akan ditampilkan untuk Anda review terlebih dahulu sebelum dipasang.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-[#FF453A]/10 border border-[#FF453A]/30 text-xs text-[#FF453A]">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#2A2A2E] bg-[#101014]">
          <button
            type="button"
            onClick={closeAll}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200"
          >
            Batal
          </button>
          {tab === 'code' && (
            <button
              type="button"
              onClick={handleStageCode}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5]"
            >
              Review Script
            </button>
          )}
          {tab === 'url' && (
            <button
              type="button"
              disabled={fetching}
              onClick={() => void handleFetchUrl()}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5] disabled:opacity-50"
            >
              {fetching ? 'Mengambil...' : 'Fetch & Review'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
