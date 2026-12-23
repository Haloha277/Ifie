import { ChevronDown, ChevronUp, FileCode2, Info, Puzzle, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useBrowserStore } from '../../stores/useBrowserStore';

export function ExtensionsPanel() {
  const extensions = useBrowserStore((s) => s.extensions);
  const toggleExtension = useBrowserStore((s) => s.toggleExtension);
  const updateExtensionSetting = useBrowserStore((s) => s.updateExtensionSetting);
  const navigateTo = useBrowserStore((s) => s.navigateTo);

  const [expandedId, setExpandedId] = useState<string | null>(extensions[0]?.id || null);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Extensions
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            IFIE sandboxed modular extension architecture with explicit permission scoping
          </p>
        </div>

        {/* Userscripts Manager Quick Entry */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#7C5CFF]/15 flex items-center justify-center shrink-0">
              <FileCode2 className="w-5 h-5 text-[#7C5CFF]" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                IFIE Userscripts Manager
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Kelola userscript kustom dengan editor JS, GM_* API, dan sandbox isolasi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void navigateTo('ifie://userscripts')}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#6A48F5] whitespace-nowrap shrink-0"
          >
            Buka Userscripts
          </button>
        </div>

        {/* Honest Platform Architecture Scope Notice */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.08] flex items-start gap-3 text-xs text-zinc-600 dark:text-zinc-400">
          <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--ifie-accent)' }} />
          <p className="leading-relaxed">
            IFIE runs an internal permission-scoped extension runtime. Extensions only receive access to explicitly granted capabilities (Reader structure, appearance filters, link inspection) and do not load unverified third-party Chrome Web Store packages.
          </p>
        </div>

        <div className="space-y-3">
          {extensions.map((ext) => {
            const expanded = expandedId === ext.id;
            return (
              <div
                key={ext.id}
                className="rounded-2xl bg-white dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.08] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-4 p-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-[#21212A] flex items-center justify-center shrink-0">
                      <Puzzle
                        className="w-5 h-5"
                        style={ext.enabled ? { color: 'var(--ifie-accent)' } : undefined}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {ext.name}
                        </h2>
                        <span className="text-[11px] font-mono-code text-zinc-500">
                          {ext.version}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {ext.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleExtension(ext.id)}
                      aria-label={`Toggle ${ext.name}`}
                      className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                        ext.enabled ? '' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                      style={ext.enabled ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
                    >
                      <span
                        className={`w-4 h-4 rounded-full bg-white transition-transform ${
                          ext.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : ext.id)}
                      aria-label="Extension details"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                    >
                      {expanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-zinc-200 dark:border-white/[0.06] bg-zinc-50/60 dark:bg-[#14141A] space-y-3 text-xs">
                    <div>
                      <span className="text-zinc-500">Author:</span>{' '}
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {ext.author}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500">Runtime Scope:</span>{' '}
                      <span className="text-zinc-700 dark:text-zinc-300">
                        {ext.capabilitiesSummary}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span className="text-zinc-500">Granted Permissions:</span>
                      <span className="font-mono-code text-zinc-700 dark:text-zinc-200">
                        {ext.permissions.join(' · ')}
                      </span>
                    </div>

                    {/* Extension Settings */}
                    {Object.keys(ext.settings).length > 0 && (
                      <div className="pt-2 space-y-2">
                        <div className="font-semibold text-zinc-700 dark:text-zinc-300">
                          Extension Settings
                        </div>
                        {Object.entries(ext.settings).map(([k, val]) =>
                          typeof val === 'boolean' ? (
                            <label
                              key={k}
                              className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#1C1C23] border border-zinc-200 dark:border-white/[0.07]"
                            >
                              <span className="font-mono-code">{k}</span>
                              <input
                                type="checkbox"
                                checked={val}
                                onChange={(e) =>
                                  updateExtensionSetting(ext.id, k, e.target.checked)
                                }
                                className="accent-[var(--ifie-accent)]"
                              />
                            </label>
                          ) : (
                            <div
                              key={k}
                              className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#1C1C23] border border-zinc-200 dark:border-white/[0.07]"
                            >
                              <span className="font-mono-code">{k}</span>
                              <span className="font-mono-code text-zinc-500">{String(val)}</span>
                            </div>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
