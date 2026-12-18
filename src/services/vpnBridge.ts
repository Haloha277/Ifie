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
}

interface CapacitorVpnWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      IfieVpn?: {
        getStatus(): Promise<Partial<VpnStatusSnapshot>>;
        connect(options: { protocol: VpnProtocolMode }): Promise<Partial<VpnStatusSnapshot>>;
        disconnect(): Promise<Partial<VpnStatusSnapshot>>;
      };
    };
  };
}

function getNativeVpnPlugin() {
  const cap = (window as CapacitorVpnWindow).Capacitor;
  if (cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android') {
    return cap.Plugins?.IfieVpn;
  }
  return undefined;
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
      exitIp: res.exitIp || 'Device TUN',
      exitLocation: res.exitLocation || 'Local Device Tunnel',
      colo: res.colo || 'ANDROID',
      tlsVersion: 'Android TUN',
      dohLatencyMs: res.dohLatencyMs ?? null,
      connectedAt: res.connectedAt ?? null,
      trackersStripped: res.trackersStripped ?? 0,
      bytesRouted: res.bytesRouted ?? 0,
      privateTabsOnly: Boolean(res.privateTabsOnly),
      bypassForSearch: Boolean(res.bypassForSearch),
      autoConnect: Boolean(res.autoConnect),
      lastError: res.lastError ?? null,
      runtimeMode: 'android-vpn-service',
    };
  }

  const res = await fetch('/api/vpn/status');
  const json = (await res.json()) as VpnStatusSnapshot;
  return { ...json, runtimeMode: 'web-tunnel' };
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
  return { ...json, runtimeMode: 'web-tunnel' };
}

export async function disconnectVpn(): Promise<VpnStatusSnapshot> {
  const nativePlugin = getNativeVpnPlugin();
  if (nativePlugin) {
    await nativePlugin.disconnect();
    return fetchVpnStatus();
  }

  const res = await fetch('/api/vpn/disconnect', { method: 'POST' });
  const json = (await res.json()) as VpnStatusSnapshot;
  return { ...json, runtimeMode: 'web-tunnel' };
}

export async function updateVpnSettings(patch: {
  protocol?: VpnProtocolMode;
  privateTabsOnly?: boolean;
  bypassForSearch?: boolean;
  autoConnect?: boolean;
}): Promise<VpnStatusSnapshot> {
  const res = await fetch('/api/vpn/options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const json = (await res.json()) as VpnStatusSnapshot;
  return { ...json, runtimeMode: getNativeVpnPlugin() ? 'android-vpn-service' : 'web-tunnel' };
}

export async function testDohLookup(domain: string): Promise<{
  ok: boolean;
  domain: string;
  resolver: string;
  latencyMs: number;
  answers: Array<{ name: string; type: number; data: string; ttl: number }>;
  error?: string;
}> {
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
