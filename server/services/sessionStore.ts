import crypto from 'node:crypto';
import { env } from '../config/env.ts';

export type AiProviderId = 'openrouter' | 'gemini';

export interface SessionAiConfig {
  provider: AiProviderId;
  model: string;
  openRouterApiKey?: string;
  updatedAt: number;
}

interface SessionRecord {
  id: string;
  createdAt: number;
  lastSeenAt: number;
  aiConfig: SessionAiConfig;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const sessions = new Map<string, SessionRecord>();

function signSessionId(sessionId: string): string {
  const mac = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(sessionId)
    .digest('hex');
  return `${sessionId}.${mac}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = token.slice(0, dotIdx);
  const signature = token.slice(dotIdx + 1);
  if (!sessionId || !signature) return null;

  const expected = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(sessionId)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return sessionId;
}

function purgeExpired(): void {
  const now = Date.now();
  for (const [id, rec] of sessions.entries()) {
    if (now - rec.lastSeenAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}

export function createSession(): { token: string; record: SessionRecord } {
  purgeExpired();
  const id = crypto.randomUUID();
  const now = Date.now();
  const record: SessionRecord = {
    id,
    createdAt: now,
    lastSeenAt: now,
    aiConfig: {
      provider: 'openrouter',
      model: 'openrouter/auto',
      updatedAt: now,
    },
  };
  sessions.set(id, record);
  return { token: signSessionId(id), record };
}

export function getOrCreateSession(bearerToken?: string): {
  token: string;
  record: SessionRecord;
  isNew: boolean;
} {
  purgeExpired();
  const verifiedId = verifySessionToken(bearerToken);
  if (verifiedId) {
    const existing = sessions.get(verifiedId);
    if (existing) {
      existing.lastSeenAt = Date.now();
      return { token: bearerToken!, record: existing, isNew: false };
    }
  }
  const created = createSession();
  return { token: created.token, record: created.record, isNew: true };
}

export function updateSessionAiConfig(
  sessionId: string,
  patch: Partial<SessionAiConfig>,
): SessionAiConfig | null {
  const rec = sessions.get(sessionId);
  if (!rec) return null;
  rec.lastSeenAt = Date.now();
  rec.aiConfig = {
    ...rec.aiConfig,
    ...patch,
    updatedAt: Date.now(),
  };
  return rec.aiConfig;
}

export function clearSessionKey(sessionId: string): boolean {
  const rec = sessions.get(sessionId);
  if (!rec) return false;
  delete rec.aiConfig.openRouterApiKey;
  rec.aiConfig.updatedAt = Date.now();
  return true;
}
