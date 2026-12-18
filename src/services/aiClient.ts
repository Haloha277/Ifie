export interface AiProviderStatus {
  id: 'openrouter' | 'gemini';
  name: string;
  configured: boolean;
  defaultModel: string;
  models: Array<{ id: string; label: string; tier: string }>;
}

export interface AiStatusResponse {
  ok: boolean;
  provider: 'openrouter' | 'gemini';
  model: string;
  configured: boolean;
  keySource: 'session' | 'server-env' | 'none';
  providers: AiProviderStatus[];
}

export interface AiPageContextPayload {
  url?: string;
  title?: string;
  description?: string;
  textContent?: string;
  selectedText?: string;
}

// Held strictly in JS memory — never persisted to localStorage or sessionStorage
let memorySessionToken: string | null = null;

async function ensureSessionToken(): Promise<string> {
  if (memorySessionToken) return memorySessionToken;
  const res = await fetch('/api/ai/session', { method: 'POST' });
  const headerToken = res.headers.get('X-IFIE-Session-Token');
  const json = (await res.json()) as { sessionToken?: string };
  memorySessionToken = json.sessionToken || headerToken || null;
  if (!memorySessionToken) {
    throw new Error('Could not initialize AI session');
  }
  return memorySessionToken;
}

async function aiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await ensureSessionToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, { ...init, headers });
  const refreshedToken = res.headers.get('X-IFIE-Session-Token');
  if (refreshedToken) {
    memorySessionToken = refreshedToken;
  }
  const json = (await res.json()) as T & { ok?: boolean; error?: string };
  return json;
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  return aiFetch<AiStatusResponse>('/api/ai/status');
}

export async function saveAiConfig(payload: {
  provider: 'openrouter' | 'gemini';
  model?: string;
  apiKey?: string;
  clearKey?: boolean;
}): Promise<{
  ok: boolean;
  provider: 'openrouter' | 'gemini';
  model: string;
  configured: boolean;
  keySource: string;
  error?: string;
}> {
  return aiFetch('/api/ai/config', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function testAiConnection(payload: {
  provider?: 'openrouter' | 'gemini';
  model?: string;
}): Promise<{
  ok: boolean;
  provider: string;
  model: string;
  message: string;
  accountInfo?: {
    label?: string;
    limitRemaining?: number | null;
    isFreeTier?: boolean;
  };
}> {
  return aiFetch('/api/ai/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendAiChat(payload: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  pageContext?: AiPageContextPayload;
}): Promise<{
  ok: boolean;
  provider: string;
  model: string;
  reply?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  needsConfiguration?: boolean;
  error?: string;
}> {
  return aiFetch('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
