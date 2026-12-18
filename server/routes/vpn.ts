import { Router } from 'express';
import {
  getVpnState,
  connectVpnTunnel,
  disconnectVpnTunnel,
  resolveWithDoH,
  updateVpnOptions,
  type VpnProtocolMode,
} from '../services/vpnService.ts';

export const vpnRouter = Router();

vpnRouter.get('/status', (_req, res) => {
  res.json({ ok: true, ...getVpnState() });
});

vpnRouter.post('/connect', async (req, res) => {
  const protocol = req.body?.protocol as VpnProtocolMode | undefined;
  const privateTabsOnly =
    typeof req.body?.privateTabsOnly === 'boolean' ? req.body.privateTabsOnly : undefined;
  const bypassForSearch =
    typeof req.body?.bypassForSearch === 'boolean' ? req.body.bypassForSearch : undefined;

  const result = await connectVpnTunnel({
    protocol,
    privateTabsOnly,
    bypassForSearch,
  });

  res.status(result.connected ? 200 : 502).json({
    ok: result.connected,
    ...result,
  });
});

vpnRouter.post('/disconnect', (_req, res) => {
  const state = disconnectVpnTunnel();
  res.json({ ok: true, ...state });
});

vpnRouter.post('/options', (req, res) => {
  const protocol = req.body?.protocol as VpnProtocolMode | undefined;
  const privateTabsOnly =
    typeof req.body?.privateTabsOnly === 'boolean' ? req.body.privateTabsOnly : undefined;
  const bypassForSearch =
    typeof req.body?.bypassForSearch === 'boolean' ? req.body.bypassForSearch : undefined;
  const autoConnect =
    typeof req.body?.autoConnect === 'boolean' ? req.body.autoConnect : undefined;

  const updated = updateVpnOptions({
    protocol,
    privateTabsOnly,
    bypassForSearch,
    autoConnect,
  });
  res.json({ ok: true, ...updated });
});

vpnRouter.get('/resolve', async (req, res) => {
  const domain = typeof req.query.domain === 'string' ? req.query.domain.trim() : '';
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    res.status(400).json({ ok: false, error: 'Valid domain name is required (e.g. wikipedia.org)' });
    return;
  }

  const result = await resolveWithDoH(domain);
  res.status(result.ok ? 200 : 502).json(result);
});
