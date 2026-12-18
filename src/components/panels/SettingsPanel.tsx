import {
  Cpu,
  Download,
  Info,
  Palette,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getBrowserEngine } from '../../engines/EngineFactory';
import { useBrowserStore } from '../../stores/useBrowserStore';
import type {
  CookiePolicy,
  SearchEngineId,
  SecureDnsProvider,
  ThemeMode,
  WallpaperId,
} from '../../types/browser';
import { SEARCH_ENGINES } from '../../utils/url';
import { IfieLogo } from '../icons/IfieLogo';

const ACCENT_SWATCHES = [
  { name: 'Coral', hex: '#FF5A36' },
  { name: 'Cobalt', hex: '#3B82F6' },
  { name: 'Violet', hex: '#7C5CFF' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Rose', hex: '#F43F5E' },
];

const WALLPAPERS: Array<{ id: WallpaperId; label: string }> = [
  { id: 'celestial', label: 'Celestial' },
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'slate', label: 'Slate' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'minimal', label: 'Minimal' },
];

type SettingsSection = 'appearance' | 'search' | 'privacy' | 'downloads' | 'about';

export function SettingsPanel() {
  const settings = useBrowserStore((s) => s.settings);
  const updateSettings = useBrowserStore((s) => s.updateSettings);
  const resetSettings = useBrowserStore((s) => s.resetSettings);
  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);

  const [section, setSection] = useState<SettingsSection>('appearance');
  const [query, setQuery] = useState('');
  const engineCaps = useMemo(() => getBrowserEngine().getCapabilities(), []);

  const sections: Array<{ id: SettingsSection; label: string; icon: typeof Palette }> = [
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'search', label: 'Search Engine', icon: Search },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield },
    { id: 'downloads', label: 'Performance & Downloads', icon: Download },
    { id: 'about', label: 'About IFIE', icon: Info },
  ];

  const q = query.trim().toLowerCase();

  const renderToggle = (
    label: string,
    description: string,
    checked: boolean,
    onChange: (next: boolean) => void,
  ) => (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-4 py-3 text-left"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{label}</div>
        <div className="text-xs text-zinc-500 mt-0.5">{description}</div>
      </div>
      <span
        className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
          checked ? '' : 'bg-zinc-300 dark:bg-zinc-700'
        }`}
        style={checked ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
      >
        <span
          className={`w-4 h-4 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Settings
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Customize IFIE Browser appearance, privacy, search, and hybrid engine behavior
            </p>
          </div>

          <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08] w-full sm:w-72">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search settings..."
              className="flex-1 bg-transparent text-sm focus:outline-none min-w-0"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-[220px_1fr] gap-6 items-start">
          {/* Category Nav */}
          <nav className="flex md:flex-col gap-1 overflow-x-auto pb-1">
            {sections.map((item) => {
              const Icon = item.icon;
              const active = section === item.id && !q;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSection(item.id);
                  }}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#1E1E26] text-zinc-950 dark:text-white border border-zinc-200 dark:border-white/[0.1] shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={active ? { color: 'var(--ifie-accent)' } : undefined}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Content Card */}
          <div className="rounded-2xl bg-white dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.08] p-5 md:p-6 space-y-6">
            {(section === 'appearance' || (q && 'theme appearance wallpaper zoom font'.includes(q))) && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Theme & Accent
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Select light, dark, or system theme and primary interface accent
                  </p>
                </div>

                {/* Theme Mode Cards (Reference Frame 018 & 028) */}
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'system', label: 'System' },
                      { id: 'light', label: 'Light' },
                      { id: 'dark', label: 'Dark' },
                    ] as Array<{ id: ThemeMode; label: string }>
                  ).map((t) => {
                    const active = settings.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => updateSettings({ theme: t.id })}
                        className={`p-3 rounded-xl border-2 text-left space-y-2 transition-colors ${
                          active
                            ? 'bg-zinc-50 dark:bg-[#202029]'
                            : 'border-zinc-200 dark:border-white/[0.08]'
                        }`}
                        style={active ? { borderColor: 'var(--ifie-accent)' } : undefined}
                      >
                        <div
                          className={`h-10 rounded-lg border ${
                            t.id === 'light'
                              ? 'bg-white border-zinc-200'
                              : t.id === 'dark'
                                ? 'bg-[#0F0F12] border-white/10'
                                : 'bg-gradient-to-r from-white via-zinc-200 to-[#0F0F12] border-zinc-300 dark:border-white/10'
                          }`}
                        />
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {t.label}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Accent Swatches (Reference Frame 028) */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Accent Color
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {ACCENT_SWATCHES.map((swatch) => {
                      const active = settings.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => updateSettings({ accentColor: swatch.hex })}
                          title={swatch.name}
                          aria-label={`Select ${swatch.name} accent`}
                          className={`w-8 h-8 rounded-full transition-transform ${
                            active ? 'scale-110 ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-[#17171D]' : ''
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Wallpaper Picker */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Homepage Wallpaper
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {WALLPAPERS.map((wp) => (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => updateSettings({ wallpaper: wp.id })}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                          settings.wallpaper === wp.id
                            ? 'text-white border-transparent'
                            : 'bg-zinc-100 dark:bg-[#202028] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300'
                        }`}
                        style={
                          settings.wallpaper === wp.id
                            ? { backgroundColor: 'var(--ifie-accent)' }
                            : undefined
                        }
                      >
                        {wp.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accessibility & Zoom Preview (Reference Frame 040) */}
                <div className="pt-4 border-t border-zinc-200 dark:border-white/[0.07] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Default Reader Font Scale</span>
                    <span className="text-xs font-semibold tabular-nums">
                      {settings.fontScale}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={140}
                    step={5}
                    value={settings.fontScale}
                    onChange={(e) => updateSettings({ fontScale: Number(e.target.value) })}
                    className="w-full accent-[var(--ifie-accent)]"
                  />
                  <div
                    className="p-3.5 rounded-xl bg-zinc-100 dark:bg-[#202028] text-zinc-700 dark:text-zinc-300"
                    style={{ fontSize: `${settings.fontScale}%` }}
                  >
                    Preview: Readable text scales cleanly across IFIE Reader View and internal tools.
                  </div>
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
                  {renderToggle(
                    'Show Desktop Tab Bar',
                    'Display the multi-tab strip above the address bar on desktop viewports',
                    settings.showTabBar,
                    (v) => updateSettings({ showTabBar: v }),
                  )}
                  {renderToggle(
                    'Desktop Site by Default',
                    'Request desktop User-Agent headers when inspecting and rendering websites',
                    settings.desktopSiteDefault,
                    (v) => updateSettings({ desktopSiteDefault: v }),
                  )}
                </div>
              </div>
            )}

            {(section === 'search' || (q && 'search engine google duckduckgo'.includes(q))) && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Default Search Engine
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Used when typing non-URL queries in the address bar or homepage
                  </p>
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
                  {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((id) => {
                    const item = SEARCH_ENGINES[id];
                    const selected = settings.searchEngine === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateSettings({ searchEngine: id })}
                        className="w-full flex items-center justify-between py-3 text-left"
                      >
                        <div>
                          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {item.name}
                          </div>
                          <div className="text-xs text-zinc-500 font-mono-code">
                            {item.homeUrl}
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                            selected ? '' : 'border-zinc-400 dark:border-zinc-600'
                          }`}
                          style={selected ? { borderColor: 'var(--ifie-accent)' } : undefined}
                        >
                          {selected && (
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: 'var(--ifie-accent)' }}
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(section === 'privacy' || (q && 'privacy security https dns adblock cookies'.includes(q))) && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      Privacy & Security
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      HTTPS-first upgrading, tracker protection, DNS policy, and data controls
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUiOverlay('clearDataModalOpen', true)}
                    className="px-3.5 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Data...</span>
                  </button>
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
                  {renderToggle(
                    'HTTPS-First Navigation',
                    'Automatically upgrade HTTP addresses to HTTPS when normalizing URLs',
                    settings.httpsFirst,
                    (v) => updateSettings({ httpsFirst: v }),
                  )}
                  {renderToggle(
                    'Ad Blocker',
                    'Block known advertising scripts inside native Android WebView and Reader filtering',
                    settings.adBlockerEnabled,
                    (v) => updateSettings({ adBlockerEnabled: v }),
                  )}
                  {renderToggle(
                    'Tracker Blocker',
                    'Strip analytics parameters and block cross-site tracking beacons',
                    settings.trackerBlockerEnabled,
                    (v) => updateSettings({ trackerBlockerEnabled: v }),
                  )}
                  {renderToggle(
                    'Safe Browsing Guard',
                    'Block unsafe URI schemes (javascript:, data:) and private-network SSRF probes',
                    settings.safeBrowsingEnabled,
                    (v) => updateSettings({ safeBrowsingEnabled: v }),
                  )}
                  {renderToggle(
                    'JavaScript Execution',
                    'Allow JavaScript in embedded frames and Android WebView tabs',
                    settings.javaScriptEnabled,
                    (v) => updateSettings({ javaScriptEnabled: v }),
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Cookie Policy
                    </label>
                    <select
                      value={settings.cookiePolicy}
                      onChange={(e) =>
                        updateSettings({ cookiePolicy: e.target.value as CookiePolicy })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#202028] border border-zinc-200 dark:border-white/[0.08] text-sm"
                    >
                      <option value="allow">Allow cookies</option>
                      <option value="block_third_party">Block third-party cookies</option>
                      <option value="block_all">Block all cookies</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Secure DNS Provider
                    </label>
                    <select
                      value={settings.secureDns}
                      onChange={(e) =>
                        updateSettings({ secureDns: e.target.value as SecureDnsProvider })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#202028] border border-zinc-200 dark:border-white/[0.08] text-sm"
                    >
                      <option value="cloudflare">Cloudflare (1.1.1.1)</option>
                      <option value="google">Google Public DNS (8.8.8.8)</option>
                      <option value="quad9">Quad9 (9.9.9.9)</option>
                      <option value="auto">System Default</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {(section === 'downloads' || (q && 'download tab memory suspension'.includes(q))) && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Performance & Downloads
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Memory management for inactive tabs and download preferences
                  </p>
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
                  {renderToggle(
                    'Automatic Tab Suspension',
                    'Hibernate least-recently-used background tabs when more than 4 tabs are open',
                    settings.tabSuspensionEnabled,
                    (v) => updateSettings({ tabSuspensionEnabled: v }),
                  )}
                  {renderToggle(
                    'Ask Before Downloading',
                    'Confirm destination filename prior to initiating file downloads',
                    settings.askBeforeDownload,
                    (v) => updateSettings({ askBeforeDownload: v }),
                  )}
                  {renderToggle(
                    'Data Saver Mode',
                    'Prefer lightweight extracted Reader views over full embedded media frames',
                    settings.dataSaverEnabled,
                    (v) => updateSettings({ dataSaverEnabled: v }),
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Default Download Directory (Android / Local)
                  </label>
                  <input
                    type="text"
                    value={settings.downloadFolder}
                    onChange={(e) => updateSettings({ downloadFolder: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#202028] border border-zinc-200 dark:border-white/[0.08] text-sm font-mono-code"
                  />
                </div>
              </div>
            )}

            {(section === 'about' || (q && 'about ifie android engine capacitor'.includes(q))) && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <IfieLogo size={36} />
                    <div>
                      <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                        IFIE Browser
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Package ID: <span className="font-mono-code">com.ifie.browser</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={resetSettings}
                    className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-[#202028] text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Defaults</span>
                  </button>
                </div>

                {/* Live Engine Capability Matrix */}
                <div className="p-4 rounded-xl bg-zinc-100 dark:bg-[#202028] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                    <Cpu className="w-4 h-4" style={{ color: 'var(--ifie-accent)' }} />
                    <span>Active Engine Adapter: {engineCaps.platform}</span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {engineCaps.notes}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-[#17171D]">
                      <span className="text-zinc-500">Full Unblocked Frames</span>
                      <span className="font-medium">
                        {engineCaps.supportsFullWebFrame ? 'Native WebView' : 'Safe Reader Fallback'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-[#17171D]">
                      <span className="text-zinc-500">Android Back Bridge</span>
                      <span className="font-medium">
                        {engineCaps.supportsNativeBackNavigation ? 'Active' : 'Web History API'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Sliders className="w-3.5 h-3.5" />
                  <span>
                    Hybrid Web-First Architecture · Capacitor Android bridge pre-configured in{' '}
                    <code className="font-mono-code">android/</code>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
