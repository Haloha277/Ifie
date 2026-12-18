import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.ts';
import type { AiProviderId } from './sessionStore.ts';

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiChatUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AiChatResult {
  ok: boolean;
  provider: AiProviderId;
  model: string;
  reply?: string;
  usage?: AiChatUsage;
  needsConfiguration?: boolean;
  error?: string;
}

export interface AiConnectionTestResult {
  ok: boolean;
  provider: AiProviderId;
  model: string;
  message: string;
  accountInfo?: {
    label?: string;
    limitRemaining?: number | null;
    isFreeTier?: boolean;
  };
}

export const OPENROUTER_MODELS = [
  { id: 'openrouter/auto', label: 'OpenRouter Auto (Recommended)', tier: 'Dynamic' },
  { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash', tier: 'Fast' },
  { id: 'anthropic/claude-3.5-sonnet', label: 'Claude 3.5 Sonnet', tier: 'Reasoning' },
  { id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini', tier: 'Balanced' },
  { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Free)', tier: 'Free' },
  { id: 'deepseek/deepseek-chat', label: 'DeepSeek Chat', tier: 'Code' },
];

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', tier: 'Fast' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', tier: 'Reasoning' },
];

export async function testProviderConnection(
  provider: AiProviderId,
  model: string,
  sessionOpenRouterKey?: string,
): Promise<AiConnectionTestResult> {
  if (provider === 'openrouter') {
    const key = sessionOpenRouterKey || env.openRouterApiKey;
    if (!key) {
      return {
        ok: false,
        provider,
        model,
        message: 'OpenRouter API key is not configured yet. Add your key in AI Settings to connect.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${key}`,
        },
      });

      if (!res.ok) {
        const text = await res.text();
        return {
          ok: false,
          provider,
          model,
          message: `OpenRouter rejected key (${res.status}): ${text.slice(0, 160)}`,
        };
      }

      const json = (await res.json()) as {
        data?: {
          label?: string;
          limit_remaining?: number | null;
          is_free_tier?: boolean;
        };
      };

      return {
        ok: true,
        provider,
        model,
        message: 'Connected to OpenRouter successfully.',
        accountInfo: {
          label: json.data?.label || 'OpenRouter Key',
          limitRemaining: json.data?.limit_remaining ?? null,
          isFreeTier: json.data?.is_free_tier,
        },
      };
    } catch (err) {
      return {
        ok: false,
        provider,
        model,
        message: err instanceof Error ? err.message : 'Network error testing OpenRouter',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // Gemini provider
  if (!env.geminiApiKey) {
    return {
      ok: false,
      provider,
      model,
      message: 'GEMINI_API_KEY is not configured in server secrets.',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
    const response = await ai.models.generateContent({
      model: model || 'gemini-2.5-flash',
      contents: 'Reply with OK.',
    });
    return {
      ok: true,
      provider,
      model: model || 'gemini-2.5-flash',
      message: response.text ? 'Connected to Gemini API successfully.' : 'Gemini responded with empty text.',
    };
  } catch (err) {
    return {
      ok: false,
      provider,
      model,
      message: err instanceof Error ? err.message : 'Failed to connect to Gemini API',
    };
  }
}

export async function runAiChat(params: {
  provider: AiProviderId;
  model: string;
  messages: AiChatMessage[];
  sessionOpenRouterKey?: string;
}): Promise<AiChatResult> {
  const { provider, model, messages, sessionOpenRouterKey } = params;

  if (provider === 'openrouter') {
    const apiKey = sessionOpenRouterKey || env.openRouterApiKey;
    if (!apiKey) {
      return {
        ok: false,
        provider,
        model,
        needsConfiguration: true,
        error:
          'OpenRouter API key is not configured. Open AI Settings to add your key securely for this session.',
      };
    }

    const selectedModel = model || 'openrouter/auto';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': env.appUrl || 'https://ifie.browser.local',
          'X-Title': 'IFIE Browser',
        },
        body: JSON.stringify({
          model: selectedModel,
          messages,
        }),
      });

      const payload = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
        error?: { message?: string };
      };

      if (!res.ok) {
        return {
          ok: false,
          provider,
          model: selectedModel,
          error: payload.error?.message || `OpenRouter error (${res.status})`,
        };
      }

      const reply = payload.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        return {
          ok: false,
          provider,
          model: selectedModel,
          error: 'Provider returned an empty response.',
        };
      }

      return {
        ok: true,
        provider,
        model: payload.model || selectedModel,
        reply,
        usage: payload.usage
          ? {
              promptTokens: payload.usage.prompt_tokens,
              completionTokens: payload.usage.completion_tokens,
              totalTokens: payload.usage.total_tokens,
            }
          : undefined,
      };
    } catch (err) {
      return {
        ok: false,
        provider,
        model: selectedModel,
        error: err instanceof Error ? err.message : 'OpenRouter request failed',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // Gemini provider
  if (!env.geminiApiKey) {
    return {
      ok: false,
      provider,
      model,
      needsConfiguration: true,
      error: 'GEMINI_API_KEY is not configured in server secrets.',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
    const systemMsg = messages.find((m) => m.role === 'system')?.content;
    const conversation = messages
      .filter((m) => m.role !== 'system')
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: model || 'gemini-2.5-flash',
      contents: conversation,
      config: systemMsg ? { systemInstruction: systemMsg } : undefined,
    });

    const reply = response.text?.trim();
    if (!reply) {
      return {
        ok: false,
        provider,
        model: model || 'gemini-2.5-flash',
        error: 'Gemini returned an empty response.',
      };
    }

    return {
      ok: true,
      provider,
      model: model || 'gemini-2.5-flash',
      reply,
      usage: response.usageMetadata
        ? {
            promptTokens: response.usageMetadata.promptTokenCount,
            completionTokens: response.usageMetadata.candidatesTokenCount,
            totalTokens: response.usageMetadata.totalTokenCount,
          }
        : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      provider,
      model: model || 'gemini-2.5-flash',
      error: err instanceof Error ? err.message : 'Gemini request failed',
    };
  }
}
