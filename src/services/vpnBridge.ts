import { Capacitor, registerPlugin } from '@capacitor/core';
export type VpnProtocolMode = 'auto' | 'cloudflare' | 'google' | 'quad9';

export interface VpnStatusSnapshot {
  connected: boolean;
  connecting: boolean;
  protocol: VpnProtocolMode;
  dnsResolverName: string;
  exitIp: string | null;
  exitLocation: string | null;
  colo: string | null;
  tlsVersion: string | null;
  dohLatencyMs: number | null;
  connectedAt: number | null;
  trackersStripped: number;
  bytesRouted: number;
  privateTabsOnly: boolean;
  bypassForSearch: boolean;
  autoConnect: boolean;
  lastError: string | null;
  runtimeMode: 'web-tunnel' | 'android-vpn-service';
  dnsOnly: boolean;
  dnsQueries?: number;
}

interface CapacitorVpnPlugin {
  getStatus(): Promise<Partial<VpnStatusSnapshot>>;
  connect(options: { protocol: VpnProtocolMode }): Promise<Partial<VpnStatusSnapshot>>;
  disconnect(): Promise<Partial<VpnStatusSnapshot>>;
  setProtocol(options: { protocol: VpnProtocolMode }): Promise<Partial<VpnStatusSnapshot>>;
}

const IfieVpn = registerPlugin<CapacitorVpnPlugin>('IfieVpn');

function getNativeVpnPlugin() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
    ? IfieVpn
    : undefined;
}

export async function fetchVpnStatus(): Promise<VpnStatusSnapshot> {
  const nativePlugin = getNativeVpnPlugin();
  if (nativePlugin) {
    const res = await nativePlugin.getStatus();
    return {
      connected: Boolean(res.connected),
      connecting: false,
      protocol: res.protocol || 'auto',
      dnsResolverName: res.dnsResolverName || 'Android VpnService DNS',
      exitIp: res.exitIp ?? null,
      exitLocation: res.exitLocation || 'DNS-only protection',
      colo: res.colo || 'ANDROID',
      tlsVersion: 'HTTPS / DoH',
      dohLatencyMs: res.dohLatencyMs ?? null,
      connectedAt: res.connectedAt ?? null,
      trackersStripped: res.trackersStripped ?? 0,
      bytesRouted: res.bytesRouted ?? 0,
      privateTabsOnly: Boolean(res.privateTabsOnly),
      bypassForSearch: Boolean(res.bypassForSearch),
      autoConnect: Boolean(res.autoConnect),
      lastError: res.lastError ?? null,
      runtimeMode: 'android-vpn-service',
      dnsOnly: true,
      dnsQueries: res.dnsQueries ?? 0,
    };
  }

  const res = await fetch('/api/vpn/status');
  const json = (await res.json()) as VpnStatusSnapshot;
  return { ...json, runtimeMode: 'web-tunnel', dnsOnly: false };
}

export async function connectVpn(options?: {
  protocol?: VpnProtocolMode;
  privateTabsOnly?: boolean;
  bypassForSearch?: boolean;
}): Promise<VpnStatusSnapshot> {
  const nativePlugin = getNativeVpnPlugin();
  if (nativePlugin) {
    await nativePlugin.connect({ protocol: options?.protocol || 'auto' });
    return fetchVpnStatus();
  }

  const res = await fetch('/api/vpn/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options || {}),
  });
  const json = (await res.json()) as VpnStatusSnapshot;
  return { ...json, runtimeMode: 'web-tunnel', dnsOnly: false };
}

export async function disconnectVpn(): Promise<VpnStatusSnapshot> {
  const nativePlugin = getNativeVpnPlugin();
  if (nativePlugin) {
    await nativePlugin.disconnect();
    return fetchVpnStatus();
  }

  const res = await fetch('/api/vpn/disconnect', { method: 'POST' });
  const json = (await res.json()) as VpnStatusSnapshot;
  return { ...json, runtimeMode: 'web-tunnel', dnsOnly: false };
}

export async function updateVpnSettings(patch: {
  protocol?: VpnProtocolMode;
  privateTabsOnly?: boolean;
  bypassForSearch?: boolean;
  autoConnect?: boolean;
}): Promise<VpnStatusSnapshot> 
  const nativePlugin = getNativeVpnPlugin();
  if (nativePlugin) {
    if (patch.protocol) await nativePlugin.setProtocol({ protocol: patch.protocol });
    return fetchVpnStatus();
  }
{
  const res = await fetch('/api/vpn/options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const json = (await res.json()) as VpnStatusSnapshot;
  return { ...json, runtimeMode: getNativeVpnPlugin() ? 'android-vpn-service' : 'web-tunnel', dnsOnly: Boolean(getNativeVpnPlugin()) };
}

export async function testDohLookup(domain: string): Promise<{
  ok: boolean;
  domain: string;
  resolver: string;
  latencyMs: number;
  answers: Array<{ name: string; type: number; data: string; ttl: number }>;
  error?: string;
}> {
  const nativePlugin = getNativeVpnPlugin();
  if (nativePlugin) {
    const started = Date.now();
    const status = await nativePlugin.getStatus();
    const provider = status.protocol || 'auto';
    const endpoint = provider === 'google'
      ? 'https://dns.google/resolve'
      : provider === 'quad9'
        ? 'https://dns.quad9.net/dns-query'
        : 'https://cloudflare-dns.com/dns-query';
    try {
      const response = await fetch(`${endpoint}?name=${encodeURIComponent(domain)}&type=A`, {
        headers: { Accept: 'application/dns-json' },
      });
      if (!response.ok) throw new Error(`DoH HTTP ${response.status}`);
      const payload = await response.json() as { Status?: number; Answer?: Array<{ name: string; type: number; data: string; TTL: number }> };
      return {
        ok: payload.Status === 0,
        domain,
        resolver: provider === 'google' ? 'Google DoH' : provider === 'quad9' ? 'Quad9 DoH' : 'Cloudflare DoH',
        latencyMs: Date.now() - started,
        answers: (payload.Answer || []).map((answer) => ({ name: answer.name, type: answer.type, data: answer.data, ttl: answer.TTL })),
        error: payload.Status && payload.Status !== 0 ? `DNS status ${payload.Status}` : undefined,
      };
    } catch (error) {
      return { ok: false, domain, resolver: 'DoH', latencyMs: Date.now() - started, answers: [], error: error instanceof Error ? error.message : 'DoH lookup failed' };
    }
  }
  const res = await fetch(`/api/vpn/resolve?domain=${encodeURIComponent(domain)}`);
  return (await res.json()) as {
    ok: boolean;
    domain: string;
    resolver: string;
    latencyMs: number;
    answers: Array<{ name: string; type: number; data: string; ttl: number }>;
    error?: string;
  };
}
