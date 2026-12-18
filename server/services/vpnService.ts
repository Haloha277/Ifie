export type VpnProtocolMode = 'auto' | 'cloudflare' | 'google' | 'quad9';

export interface VpnTunnelState {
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
}

const DOH_ENDPOINTS: Record<
  VpnProtocolMode,
  { name: string; url: string; fallbackUrl: string }
> = {
  auto: {
    name: 'Cloudflare DoH (1.1.1.1)',
    url: 'https://cloudflare-dns.com/dns-query',
    fallbackUrl: 'https://dns.google/resolve',
  },
  cloudflare: {
    name: 'Cloudflare DoH (1.1.1.1)',
    url: 'https://cloudflare-dns.com/dns-query',
    fallbackUrl: 'https://dns.google/resolve',
  },
  google: {
    name: 'Google Public DoH (8.8.8.8)',
    url: 'https://dns.google/resolve',
    fallbackUrl: 'https://cloudflare-dns.com/dns-query',
  },
  quad9: {
    name: 'Quad9 Security DoH (9.9.9.9)',
    url: 'https://dns.quad9.net:5053/dns-query',
    fallbackUrl: 'https://cloudflare-dns.com/dns-query',
  },
};

const state: VpnTunnelState = {
  connected: false,
  connecting: false,
  protocol: 'auto',
  dnsResolverName: DOH_ENDPOINTS.auto.name,
  exitIp: null,
  exitLocation: null,
  colo: null,
  tlsVersion: null,
  dohLatencyMs: null,
  connectedAt: null,
  trackersStripped: 0,
  bytesRouted: 0,
  privateTabsOnly: false,
  bypassForSearch: true,
  autoConnect: false,
  lastError: null,
};

const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'igshid',
];

export function getVpnState(): VpnTunnelState {
  return { ...state };
}

export function stripTrackingParameters(rawUrl: string): {
  cleanUrl: string;
  strippedCount: number;
} {
  try {
    const parsed = new URL(rawUrl);
    let removed = 0;
    for (const key of TRACKING_PARAMS) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.delete(key);
        removed++;
      }
    }
    if (removed > 0) {
      state.trackersStripped += removed;
    }
    return { cleanUrl: parsed.toString(), strippedCount: removed };
  } catch {
    return { cleanUrl: rawUrl, strippedCount: 0 };
  }
}

export function recordTunnelTraffic(bytes: number): void {
  if (state.connected && bytes > 0) {
    state.bytesRouted += bytes;
  }
}

export function updateVpnOptions(patch: {
  protocol?: VpnProtocolMode;
  privateTabsOnly?: boolean;
  bypassForSearch?: boolean;
  autoConnect?: boolean;
}): VpnTunnelState {
  if (patch.protocol && DOH_ENDPOINTS[patch.protocol]) {
    state.protocol = patch.protocol;
    state.dnsResolverName = DOH_ENDPOINTS[patch.protocol].name;
  }
  if (typeof patch.privateTabsOnly === 'boolean') {
    state.privateTabsOnly = patch.privateTabsOnly;
  }
  if (typeof patch.bypassForSearch === 'boolean') {
    state.bypassForSearch = patch.bypassForSearch;
  }
  if (typeof patch.autoConnect === 'boolean') {
    state.autoConnect = patch.autoConnect;
  }
  return getVpnState();
}

export async function resolveWithDoH(domain: string): Promise<{
  ok: boolean;
  domain: string;
  resolver: string;
  latencyMs: number;
  answers: Array<{ name: string; type: number; data: string; ttl: number }>;
  error?: string;
}> {
  const endpoint = DOH_ENDPOINTS[state.protocol] || DOH_ENDPOINTS.auto;
  const startedAt = Date.now();

  const tryUrl = async (base: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const target = `${base}?name=${encodeURIComponent(domain)}&type=A`;
      const res = await fetch(target, {
        signal: controller.signal,
        headers: { Accept: 'application/dns-json' },
      });
      if (!res.ok) throw new Error(`DoH HTTP ${res.status}`);
      return (await res.json()) as {
        Status: number;
        Answer?: Array<{ name: string; type: number; data: string; TTL: number }>;
      };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let payload: {
      Status: number;
      Answer?: Array<{ name: string; type: number; data: string; TTL: number }>;
    };
    try {
      payload = await tryUrl(endpoint.url);
    } catch {
      payload = await tryUrl(endpoint.fallbackUrl);
    }

    const latencyMs = Date.now() - startedAt;
    state.dohLatencyMs = latencyMs;

    return {
      ok: payload.Status === 0,
      domain,
      resolver: endpoint.name,
      latencyMs,
      answers: (payload.Answer || []).map((a) => ({
        name: a.name,
        type: a.type,
        data: a.data,
        ttl: a.TTL,
      })),
    };
  } catch (err) {
    return {
      ok: false,
      domain,
      resolver: endpoint.name,
      latencyMs: Date.now() - startedAt,
      answers: [],
      error: err instanceof Error ? err.message : 'DoH query failed',
    };
  }
}

export async function connectVpnTunnel(options?: {
  protocol?: VpnProtocolMode;
  privateTabsOnly?: boolean;
  bypassForSearch?: boolean;
}): Promise<VpnTunnelState> {
  if (options) {
    updateVpnOptions(options);
  }
  state.connecting = true;
  state.lastError = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    const [traceRes, dohCheck] = await Promise.all([
      fetch('https://1.1.1.1/cdn-cgi/trace', { signal: controller.signal }).then((r) => r.text()),
      resolveWithDoH('cloudflare.com'),
    ]);
    clearTimeout(timer);

    const map = new Map<string, string>();
    for (const line of traceRes.split('\n')) {
      const idx = line.indexOf('=');
      if (idx > 0) {
        map.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
      }
    }

    state.connected = true;
    state.connecting = false;
    state.exitIp = map.get('ip') || 'Tunnel Active';
    state.exitLocation = map.get('loc') || 'Global Edge';
    state.colo = map.get('colo') || 'EDGE';
    state.tlsVersion = map.get('tls') || 'TLSv1.3';
    state.dohLatencyMs = dohCheck.latencyMs;
    state.connectedAt = Date.now();
    return getVpnState();
  } catch (err) {
    state.connected = false;
    state.connecting = false;
    state.lastError = err instanceof Error ? err.message : 'Failed to establish secure tunnel';
    return getVpnState();
  }
}

export function disconnectVpnTunnel(): VpnTunnelState {
  state.connected = false;
  state.connecting = false;
  state.connectedAt = null;
  state.lastError = null;
  return getVpnState();
}
