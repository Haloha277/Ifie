import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Globe,
  Lock,
  Power,
  Shield,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import {
  connectVpn,
  disconnectVpn,
  fetchVpnStatus,
  testDohLookup,
  updateVpnSettings,
  type VpnProtocolMode,
  type VpnStatusSnapshot,
} from '../../services/vpnBridge';
import { useBrowserStore } from '../../stores/useBrowserStore';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function VpnPanel() {
  const settings = useBrowserStore((s) => s.settings);
  const updateSettings = useBrowserStore((s) => s.updateSettings);
  const goHome = useBrowserStore((s) => s.goHome);
  const showToast = useBrowserStore((s) => s.showToast);

  const [vpn, setVpn] = useState<VpnStatusSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [testDomain, setTestDomain] = useState('wikipedia.org');
  const [dnsResult, setDnsResult] = useState<{
    ok: boolean;
    resolver: string;
    latencyMs: number;
    answers: Array<{ data: string; ttl: number }>;
    error?: string;
  } | null>(null);
  const [testingDns, setTestingDns] = useState(false);

  useEffect(() => {
    void fetchVpnStatus()
      .then((s) => {
        setVpn(s);
        if (s.connected !== settings.vpnGuardEnabled) {
          updateSettings({ vpnGuardEnabled: s.connected });
        }
      })
      .catch(() => {
        // Ignore initial error
      });
  }, []);

  const handleToggleVpn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = vpn?.connected
        ? await disconnectVpn()
        : await connectVpn({ protocol: vpn?.protocol || 'auto' });
      setVpn(next);
      updateSettings({ vpnGuardEnabled: next.connected });
      if (next.connected) {
        showToast(`VPN Connected · Exit ${next.exitIp || 'Secured'}`);
      } else if (next.lastError) {
        showToast(next.lastError);
      } else {
        showToast('VPN Disconnected');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal mengubah DNS protection');
    } finally {
      setBusy(false);
    }
  };

  const handleProtocolChange = async (protocol: VpnProtocolMode) => {
    const next = await updateVpnSettings({ protocol });
    setVpn(next);
    if (next.connected) {
      const reconnected = await connectVpn({ protocol });
      setVpn(reconnected);
    }
  };

  const handleOptionToggle = async (
    key: 'privateTabsOnly' | 'bypassForSearch' | 'autoConnect',
    value: boolean,
  ) => {
    const next = await updateVpnSettings({ [key]: value });
    setVpn(next);
  };

  const handleTestDns = async (e: FormEvent) => {
    e.preventDefault();
    if (!testDomain.trim() || testingDns) return;
    setTestingDns(true);
    try {
      const res = await testDohLookup(testDomain.trim());
      setDnsResult(res);
    } catch (error) {
      setDnsResult({ ok: false, resolver: 'DoH', latencyMs: 0, answers: [], error: error instanceof Error ? error.message : 'DoH lookup failed' });
    } finally {
      setTestingDns(false);
    }
  };

  const connected = Boolean(vpn?.connected);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void goHome()}
              aria-label="Back to home"
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-white dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08]"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-50">
                IFIE Encrypted DNS
              </h1>
              <p className="text-xs text-zinc-500">
                {vpn?.runtimeMode === 'android-vpn-service'
                  ? 'Android DNS-only tunnel · DNS-over-HTTPS'
                  : 'DoH diagnostic · device VPN requires Android APK'}
              </p>
            </div>
          </div>
        </div>

        {/* Hero Power Card (Matching Opera Reference Frames 163-164) */}
        <div className="rounded-3xl bg-white dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.08] p-6 md:p-8 flex flex-col items-center text-center space-y-5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleVpn()}
            aria-label={connected ? 'Disconnect VPN' : 'Connect VPN'}
            className={`relative w-28 h-28 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              connected
                ? 'text-white shadow-xl'
                : 'bg-zinc-100 dark:bg-[#22222B] text-zinc-500 dark:text-zinc-300 border-2 border-zinc-300 dark:border-white/10'
            }`}
            style={
              connected
                ? {
                    backgroundColor: '#10B981',
                    boxShadow: '0 0 0 10px rgba(16, 185, 129, 0.16)',
                  }
                : undefined
            }
          >
            <Power className={`w-10 h-10 ${busy ? 'animate-pulse' : ''}`} />
          </button>

          <div className="space-y-1">
            <div
              className={`text-lg font-bold ${
                connected ? 'text-emerald-500' : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {busy ? 'Connecting DNS...' : connected ? 'DNS Protected' : 'DNS Not Protected'}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
              {connected
                ? `DNS queries are forwarded through ${vpn?.dnsResolverName}. Other app traffic is not routed through IFIE.`
                : 'Enable encrypted DNS. IFIE does not currently provide a full-device traffic VPN or hide your public IP.'}
            </p>
          </div>

          {vpn?.lastError && (
            <p className="text-xs text-rose-500">{vpn.lastError}</p>
          )}

          {/* Real Live Metrics Grid */}
          <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 text-left">
            <div className="p-3 rounded-2xl bg-zinc-100 dark:bg-[#202028]">
              <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                <Globe className="w-3 h-3" />
                <span>DNS Resolver</span>
              </div>
              <div className="text-xs font-semibold font-mono-code text-zinc-900 dark:text-zinc-100 mt-1 truncate tabular-nums">
                {connected ? vpn?.dnsResolverName || 'DoH' : 'System DNS'}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-zinc-100 dark:bg-[#202028]">
              <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                <Zap className="w-3 h-3" />
                <span>Protection</span>
              </div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mt-1 truncate">
                {connected ? 'DNS-only' : 'Off'}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-zinc-100 dark:bg-[#202028]">
              <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                <Activity className="w-3 h-3" />
                <span>DoH Latency</span>
              </div>
              <div className="text-xs font-semibold font-mono-code text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
                {vpn?.dohLatencyMs !== null && vpn?.dohLatencyMs !== undefined
                  ? `${vpn.dohLatencyMs} ms`
                  : '—'}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-zinc-100 dark:bg-[#202028]">
              <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>DNS Queries</span>
              </div>
              <div className="text-xs font-semibold font-mono-code text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
                {vpn?.dnsQueries ?? 0}
              </div>
            </div>
          </div>
        </div>

        {/* Protocol & Options (Matching Reference Frame 163-164) */}
        <div className="rounded-2xl bg-white dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.08] p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
              Encrypted DNS Provider
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto (Recommended)' },
                  { id: 'cloudflare', label: 'Cloudflare 1.1.1.1' },
                  { id: 'google', label: 'Google 8.8.8.8' },
                  { id: 'quad9', label: 'Quad9 9.9.9.9' },
                ] as Array<{ id: VpnProtocolMode; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void handleProtocolChange(p.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                    vpn?.protocol === p.id
                      ? 'text-white border-transparent'
                      : 'bg-zinc-100 dark:bg-[#202028] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300'
                  }`}
                  style={vpn?.protocol === p.id ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-white/[0.07]">
            {vpn?.runtimeMode === 'android-vpn-service' ? (
              <p className="py-3 text-xs leading-relaxed text-zinc-500">Android mode currently protects DNS requests system-wide. Per-tab routing, search bypass, and automatic reconnect are not available in this build.</p>
            ) : [
              {
                key: 'privateTabsOnly' as const,
                title: 'Use VPN for private tabs only',
                desc: 'Keep normal tabs on direct connection while isolating private sessions',
                checked: Boolean(vpn?.privateTabsOnly),
              },
              {
                key: 'bypassForSearch' as const,
                title: 'Bypass VPN for local search',
                desc: 'Allow search engines to preserve regional accuracy when enabled',
                checked: Boolean(vpn?.bypassForSearch),
              },
              {
                key: 'autoConnect' as const,
                title: 'Connect automatically on startup',
                desc: 'Establish encrypted DNS and tunnel protection when IFIE launches',
                checked: Boolean(vpn?.autoConnect),
              },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => void handleOptionToggle(opt.key, !opt.checked)}
                className="w-full flex items-center justify-between gap-4 py-3 text-left"
              >
                <div>
                  <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {opt.title}
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">{opt.desc}</div>
                </div>
                <span
                  className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                    opt.checked ? '' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                  style={opt.checked ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      opt.checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Live DoH Verification Tool */}
        <div className="rounded-2xl bg-white dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.08] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Lock className="w-4 h-4" style={{ color: 'var(--ifie-accent)' }} />
            <span>Test Encrypted DNS (DoH)</span>
          </div>
          <form onSubmit={handleTestDns} className="flex gap-2">
            <input
              type="text"
              value={testDomain}
              onChange={(e) => setTestDomain(e.target.value)}
              placeholder="wikipedia.org"
              className="flex-1 h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#202028] border border-zinc-200 dark:border-white/[0.08] text-xs font-mono-code focus:outline-none"
            />
            <button
              type="submit"
              disabled={testingDns}
              className="px-4 h-10 rounded-xl text-xs font-semibold text-white shrink-0"
              style={{ backgroundColor: 'var(--ifie-accent)' }}
            >
              {testingDns ? 'Resolving...' : 'Verify DoH'}
            </button>
          </form>

          {dnsResult && (
            <div className="p-3 rounded-xl bg-zinc-100 dark:bg-[#202028] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5 text-emerald-500">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{dnsResult.resolver}</span>
                </span>
                <span className="font-mono-code tabular-nums text-zinc-500">
                  {dnsResult.latencyMs} ms
                </span>
              </div>
              {dnsResult.answers.length > 0 ? (
                <div className="font-mono-code text-[11px] text-zinc-700 dark:text-zinc-300 space-y-0.5">
                  {dnsResult.answers.slice(0, 4).map((a, i) => (
                    <div key={i}>
                      A {a.data} (TTL {a.ttl}s)
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-rose-500">{dnsResult.error || 'No A records returned'}</p>
              )}
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-[#17171D] border border-zinc-200 dark:border-white/[0.07] flex items-start gap-3 text-xs text-zinc-600 dark:text-zinc-400">
          <Shield className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--ifie-accent)' }} />
          <p className="leading-relaxed">
            Android mode routes only DNS requests for the selected resolver through a local TUN interface and forwards them using DNS-over-HTTPS. Normal web traffic stays on the device's regular connection; this is not a full VPN.
          </p>
        </div>
      </div>
    </div>
  );
}
