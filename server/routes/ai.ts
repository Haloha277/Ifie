import { Router } from 'express';
import { env } from '../config/env.ts';
import { attachSession, type SessionRequest } from '../middleware/security.ts';
import {
  GEMINI_MODELS,
  OPENROUTER_MODELS,
  runAiChat,
  testProviderConnection,
  type AiChatMessage,
} from '../services/aiProviders.ts';
import {
  clearSessionKey,
  updateSessionAiConfig,
  type AiProviderId,
} from '../services/sessionStore.ts';

export const aiRouter = Router();

aiRouter.use(attachSession);

aiRouter.post('/session', (req: SessionRequest, res) => {
  res.json({
    ok: true,
    sessionToken: req.ifieSessionToken,
  });
});

aiRouter.get('/status', (req: SessionRequest, res) => {
  const cfg = req.ifieAiConfig!;
  const hasSessionOpenRouterKey = Boolean(cfg.openRouterApiKey);
  const hasEnvOpenRouterKey = Boolean(env.openRouterApiKey);
  const hasEnvGeminiKey = Boolean(env.geminiApiKey);

  const activeConfigured =
    cfg.provider === 'openrouter'
      ? hasSessionOpenRouterKey || hasEnvOpenRouterKey
      : hasEnvGeminiKey;

  res.json({
    ok: true,
    provider: cfg.provider,
    model: cfg.model,
    configured: activeConfigured,
    keySource:
      cfg.provider === 'openrouter'
        ? hasSessionOpenRouterKey
          ? 'session'
          : hasEnvOpenRouterKey
            ? 'server-env'
            : 'none'
        : hasEnvGeminiKey
          ? 'server-env'
          : 'none',
    providers: [
      {
        id: 'openrouter',
        name: 'OpenRouter',
        configured: hasSessionOpenRouterKey || hasEnvOpenRouterKey,
        defaultModel: 'openrouter/auto',
        models: OPENROUTER_MODELS,
      },
      {
        id: 'gemini',
        name: 'Google Gemini (Server)',
        configured: hasEnvGeminiKey,
        defaultModel: 'gemini-2.5-flash',
        models: GEMINI_MODELS,
      },
    ],
  });
});

aiRouter.post('/config', (req: SessionRequest, res) => {
  const sessionId = req.ifieSessionId!;
  const providerRaw = req.body?.provider;
  const modelRaw = typeof req.body?.model === 'string' ? req.body.model.trim() : undefined;
  const apiKeyRaw = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : undefined;
  const clearKey = Boolean(req.body?.clearKey);

  const provider: AiProviderId = providerRaw === 'gemini' ? 'gemini' : 'openrouter';

  if (clearKey) {
    clearSessionKey(sessionId);
  }

  const patch: {
    provider: AiProviderId;
    model?: string;
    openRouterApiKey?: string;
  } = { provider };

  if (modelRaw && modelRaw.length <= 120) {
    patch.model = modelRaw;
  } else if (provider === 'gemini' && !req.ifieAiConfig?.model.startsWith('gemini-')) {
    patch.model = 'gemini-2.5-flash';
  } else if (provider === 'openrouter' && req.ifieAiConfig?.model.startsWith('gemini-')) {
    patch.model = 'openrouter/auto';
  }

  if (apiKeyRaw && !clearKey) {
    if (apiKeyRaw.length < 10 || apiKeyRaw.length > 300) {
      res.status(400).json({ ok: false, error: 'Invalid API key length' });
      return;
    }
    patch.openRouterApiKey = apiKeyRaw;
  }

  const updated = updateSessionAiConfig(sessionId, patch);
  if (!updated) {
    res.status(404).json({ ok: false, error: 'Session not found' });
    return;
  }

  const configured =
    updated.provider === 'openrouter'
      ? Boolean(updated.openRouterApiKey || env.openRouterApiKey)
      : Boolean(env.geminiApiKey);

  res.json({
    ok: true,
    provider: updated.provider,
    model: updated.model,
    configured,
    keySource:
      updated.provider === 'openrouter'
        ? updated.openRouterApiKey
          ? 'session'
          : env.openRouterApiKey
            ? 'server-env'
            : 'none'
        : env.geminiApiKey
          ? 'server-env'
          : 'none',
  });
});

aiRouter.post('/test', async (req: SessionRequest, res) => {
  const cfg = req.ifieAiConfig!;
  const provider: AiProviderId =
    req.body?.provider === 'gemini'
      ? 'gemini'
      : req.body?.provider === 'openrouter'
        ? 'openrouter'
        : cfg.provider;
  const model =
    typeof req.body?.model === 'string' && req.body.model.trim()
      ? req.body.model.trim()
      : cfg.model;

  const result = await testProviderConnection(provider, model, cfg.openRouterApiKey);
  res.status(result.ok ? 200 : 400).json(result);
});

aiRouter.post('/chat', async (req: SessionRequest, res) => {
  const cfg = req.ifieAiConfig!;
  const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const pageContext = req.body?.pageContext as
    | {
        url?: string;
        title?: string;
        description?: string;
        textContent?: string;
        selectedText?: string;
      }
    | undefined;

  if (rawMessages.length === 0) {
    res.status(400).json({ ok: false, error: 'At least one message is required' });
    return;
  }

  const sanitizedMessages: AiChatMessage[] = [];

  let systemPrompt =
    'You are the integrated AI Assistant inside IFIE Browser. Be concise, accurate, and helpful. Never fabricate browsing data you were not provided.';

  if (pageContext && (pageContext.url || pageContext.textContent || pageContext.selectedText)) {
    const contextParts: string[] = [];
    if (pageContext.title) contextParts.push(`Page Title: ${String(pageContext.title).slice(0, 200)}`);
    if (pageContext.url) contextParts.push(`Page URL: ${String(pageContext.url).slice(0, 500)}`);
    if (pageContext.description) {
      contextParts.push(`Description: ${String(pageContext.description).slice(0, 400)}`);
    }
    if (pageContext.selectedText) {
      contextParts.push(`Selected Text:\n${String(pageContext.selectedText).slice(0, 4000)}`);
    }
    if (pageContext.textContent) {
      contextParts.push(`Extracted Page Content:\n${String(pageContext.textContent).slice(0, 12000)}`);
    }
    systemPrompt += `\n\nActive Browser Context:\n${contextParts.join('\n')}`;
  }

  sanitizedMessages.push({ role: 'system', content: systemPrompt });

  for (const item of rawMessages.slice(-16)) {
    if (!item || typeof item.content !== 'string') continue;
    const role = item.role === 'assistant' ? 'assistant' : 'user';
    const content = item.content.trim().slice(0, 12000);
    if (content) {
      sanitizedMessages.push({ role, content });
    }
  }

  const result = await runAiChat({
    provider: cfg.provider,
    model: cfg.model,
    messages: sanitizedMessages,
    sessionOpenRouterKey: cfg.openRouterApiKey,
  });

  if (!result.ok) {
    res.status(result.needsConfiguration ? 401 : 502).json(result);
    return;
  }

  res.json(result);
});
