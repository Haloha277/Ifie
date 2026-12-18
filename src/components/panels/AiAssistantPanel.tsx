import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileText,
  KeyRound,
  Languages,
  Send,
  Settings2,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  type AiStatusResponse,
  fetchAiStatus,
  saveAiConfig,
  sendAiChat,
  testAiConnection,
} from '../../services/aiClient';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { isInternalUrl } from '../../utils/url';

export function AiAssistantPanel() {
  const open = useBrowserStore((s) => s.aiDrawerOpen);
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const aiMessages = useBrowserStore((s) => s.aiMessages);
  const privateAiMessages = useBrowserStore((s) => s.privateAiMessages);
  const aiPendingQuote = useBrowserStore((s) => s.aiPendingQuote);

  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const addAiMessage = useBrowserStore((s) => s.addAiMessage);
  const clearAiChat = useBrowserStore((s) => s.clearAiChat);
  const setAiPendingQuote = useBrowserStore((s) => s.setAiPendingQuote);
  const showToast = useBrowserStore((s) => s.showToast);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const isPrivate = activeTab.isPrivate;
  const messages = isPrivate ? privateAiMessages : aiMessages;
  const isInternal = isInternalUrl(activeTab.url);

  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [settingsMode, setSettingsMode] = useState(false);
  const [provider, setProvider] = useState<'openrouter' | 'gemini'>('openrouter');
  const [model, setModel] = useState('openrouter/auto');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testing, setTesting] = useState(false);

  const [input, setInput] = useState('');
  const [attachPageContext, setAttachPageContext] = useState(true);
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    void fetchAiStatus()
      .then((res) => {
        setStatus(res);
        setProvider(res.provider);
        setModel(res.model);
      })
      .catch(() => {
        // Ignore initial load error; UI handles gracefully
      });
  }, [open]);

  useEffect(() => {
    if (open && aiPendingQuote) {
      setInput(aiPendingQuote);
      setAiPendingQuote('');
    }
  }, [open, aiPendingQuote, setAiPendingQuote]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  if (!open) return null;

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setTestResult(null);
    try {
      const res = await saveAiConfig({
        provider,
        model: model.trim() || (provider === 'openrouter' ? 'openrouter/auto' : 'gemini-2.5-flash'),
        apiKey: apiKeyInput.trim() || undefined,
      });
      if (res.ok) {
        setApiKeyInput('');
        const refreshed = await fetchAiStatus();
        setStatus(refreshed);
        setTestResult({
          ok: true,
          message: res.configured
            ? `Saved ${res.provider} configuration (${res.model}).`
            : 'Model preference saved. Add an API key to enable requests.',
        });
      } else {
        setTestResult({ ok: false, message: res.error || 'Could not save settings' });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to update AI settings',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleClearKey = async () => {
    setSavingConfig(true);
    try {
      await saveAiConfig({ provider, model, clearKey: true });
      const refreshed = await fetchAiStatus();
      setStatus(refreshed);
      setTestResult({ ok: true, message: 'Session API key cleared from server memory.' });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAiConnection({ provider, model });
      const extra =
        res.ok && res.accountInfo?.limitRemaining !== undefined && res.accountInfo?.limitRemaining !== null
          ? ` (Remaining credits: $${res.accountInfo.limitRemaining.toFixed(4)})`
          : '';
      setTestResult({ ok: res.ok, message: `${res.message}${extra}` });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Connection test failed',
      });
    } finally {
      setTesting(false);
    }
  };

  const submitPrompt = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;
    if (!promptOverride) setInput('');

    addAiMessage(
      {
        role: 'user',
        content: text,
        contextTitle: attachPageContext && !isInternal ? activeTab.title : undefined,
      },
      isPrivate,
    );

    setSending(true);
    try {
      const historyPayload = [...messages.slice(-10), { role: 'user' as const, content: text }].map(
        (m) => ({ role: m.role, content: m.content }),
      );

      const pageContext =
        attachPageContext && (!isInternal || selectedSnippet.trim())
          ? {
              url: isInternal ? undefined : activeTab.url,
              title: isInternal ? undefined : activeTab.title,
              description: activeTab.readerData?.description,
              textContent: activeTab.readerData?.textContent,
              selectedText: selectedSnippet.trim() || undefined,
            }
          : undefined;

      const res = await sendAiChat({ messages: historyPayload, pageContext });

      if (!res.ok) {
        addAiMessage(
          {
            role: 'assistant',
            content: res.error || 'AI request could not be completed.',
            error: true,
          },
          isPrivate,
        );
        if (res.needsConfiguration) {
          setSettingsMode(true);
        }
      } else {
        addAiMessage(
          {
            role: 'assistant',
            content: res.reply || '',
            model: res.model,
            usage: res.usage,
          },
          isPrivate,
        );
      }
    } catch (err) {
      addAiMessage(
        {
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Network error contacting AI backend.',
          error: true,
        },
        isPrivate,
      );
    } finally {
      setSending(false);
    }
  };

  const activeProviderMeta = status?.providers.find((p) => p.id === provider);

  return (
    <aside
      aria-label="IFIE AI Assistant"
      className="no-print fixed inset-0 z-40 md:static md:w-[380px] lg:w-[410px] shrink-0 flex flex-col bg-white dark:bg-[#141419] border-l border-zinc-200 dark:border-white/[0.08]"
    >
      {/* Header (Reference Frame 075 & 123) */}
      <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-zinc-200 dark:border-white/[0.07]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--ifie-accent)' }} />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              IFIE AI {isPrivate ? '· Private' : ''}
            </h2>
            <p className="text-[11px] text-zinc-500 truncate">
              {status?.provider === 'gemini' ? 'Gemini' : 'OpenRouter'} ·{' '}
              {status?.model || 'openrouter/auto'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && !settingsMode && (
            <button
              type="button"
              onClick={() => clearAiChat(isPrivate)}
              title="Clear conversation"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.07]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSettingsMode(!settingsMode)}
            title="AI Provider Settings"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              settingsMode
                ? 'bg-zinc-200 dark:bg-white/15 text-zinc-950 dark:text-white'
                : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.07]'
            }`}
          >
            <Settings2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setUiOverlay('aiDrawerOpen', false)}
            aria-label="Close AI Assistant"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.07]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {settingsMode ? (
        /* API Provider Settings View */
        <form onSubmit={handleSaveConfig} className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="p-3 rounded-xl bg-zinc-100 dark:bg-[#1D1D24] text-xs text-zinc-600 dark:text-zinc-300 space-y-1">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Secure Session Storage</span>
            </div>
            <p className="leading-relaxed">
              API keys are stored exclusively in server-side memory for your current session—never in browser localStorage or frontend code.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              AI Provider
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['openrouter', 'gemini'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setProvider(p);
                    setModel(p === 'openrouter' ? 'openrouter/auto' : 'gemini-2.5-flash');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    provider === p
                      ? 'text-white border-transparent'
                      : 'bg-zinc-100 dark:bg-[#1D1D24] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300'
                  }`}
                  style={provider === p ? { backgroundColor: 'var(--ifie-accent)' } : undefined}
                >
                  {p === 'openrouter' ? 'OpenRouter (Primary)' : 'Gemini (Server)'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Model ID
            </label>
            <select
              value={
                activeProviderMeta?.models.some((m) => m.id === model) ? model : '__custom__'
              }
              onChange={(e) => {
                if (e.target.value !== '__custom__') setModel(e.target.value);
              }}
              className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#1D1D24] border border-zinc-200 dark:border-white/[0.08] text-xs"
            >
              {(activeProviderMeta?.models || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.tier})
                </option>
              ))}
              <option value="__custom__">Custom model ID...</option>
            </select>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="openrouter/auto"
              className="w-full h-9 px-3 rounded-xl bg-zinc-100 dark:bg-[#1D1D24] border border-zinc-200 dark:border-white/[0.08] text-xs font-mono-code"
            />
          </div>

          {provider === 'openrouter' ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  OpenRouter API Key
                </label>
                <span className="text-[11px] text-zinc-500">
                  {status?.keySource === 'session'
                    ? 'Active (session)'
                    : status?.keySource === 'server-env'
                      ? 'Active (server env)'
                      : 'Not configured'}
                </span>
              </div>
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="sk-or-v1-..."
                autoComplete="off"
                className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-[#1D1D24] border border-zinc-200 dark:border-white/[0.08] text-xs font-mono-code"
              />
              {status?.keySource === 'session' && (
                <button
                  type="button"
                  onClick={() => void handleClearKey()}
                  className="text-xs text-rose-500 hover:underline"
                >
                  Clear stored session key
                </button>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-zinc-100 dark:bg-[#1D1D24] text-xs text-zinc-600 dark:text-zinc-300">
              Gemini uses the server environment secret <code className="font-mono-code">GEMINI_API_KEY</code>. Status:{' '}
              <strong>{status?.providers.find((p) => p.id === 'gemini')?.configured ? 'Configured' : 'Not set'}</strong>
            </div>
          )}

          {testResult && (
            <div
              className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
                testResult.ok
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={savingConfig}
              className="flex-1 h-10 rounded-xl text-xs font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: 'var(--ifie-accent)' }}
            >
              {savingConfig ? 'Saving...' : 'Save Configuration'}
            </button>
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="px-4 h-10 rounded-xl bg-zinc-200 dark:bg-[#23232C] text-xs font-medium text-zinc-800 dark:text-zinc-100"
            >
              {testing ? 'Testing...' : 'Test'}
            </button>
          </div>
        </form>
      ) : (
        /* Chat Interface */
        <>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {status && !status.configured && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2 text-xs">
                <div className="font-semibold text-amber-800 dark:text-amber-200">
                  API Key Needed to Send Requests
                </div>
                <p className="text-amber-700 dark:text-amber-300/90 leading-relaxed">
                  Configure your OpenRouter key (default model <code className="font-mono-code">openrouter/auto</code>) in AI Settings to run live queries.
                </p>
                <button
                  type="button"
                  onClick={() => setSettingsMode(true)}
                  className="px-3 py-1.5 rounded-lg font-semibold text-white"
                  style={{ backgroundColor: 'var(--ifie-accent)' }}
                >
                  Open AI Settings
                </button>
              </div>
            )}

            {isPrivate && (
              <div className="flex items-center gap-2 text-[11px] text-violet-500">
                <Shield className="w-3.5 h-3.5" />
                <span>Private AI session · Not saved to browser history</span>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="space-y-3 pt-2">
                <p className="text-xs text-zinc-500">
                  Ask about the active page, summarize articles, or explain pasted text:
                </p>
                <div className="grid gap-2">
                  {!isInternal && (
                    <button
                      type="button"
                      onClick={() =>
                        void submitPrompt('Summarize the current page into concise bullet points.')
                      }
                      className="flex items-center gap-2.5 p-3 rounded-xl bg-zinc-100 dark:bg-[#1C1C23] hover:bg-zinc-200/70 dark:hover:bg-[#24242D] text-left text-xs font-medium"
                    >
                      <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--ifie-accent)' }} />
                      <span>Summarize "{activeTab.title}"</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void submitPrompt('Explain the key technical concepts on this page clearly.')
                    }
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-zinc-100 dark:bg-[#1C1C23] hover:bg-zinc-200/70 dark:hover:bg-[#24242D] text-left text-xs font-medium"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--ifie-accent)' }} />
                    <span>Explain key points & concepts</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void submitPrompt('Translate the main ideas into Indonesian and English.')
                    }
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-zinc-100 dark:bg-[#1C1C23] hover:bg-zinc-200/70 dark:hover:bg-[#24242D] text-left text-xs font-medium"
                  >
                    <Languages className="w-4 h-4 shrink-0" style={{ color: 'var(--ifie-accent)' }} />
                    <span>Translate page insights</span>
                  </button>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`space-y-1.5 ${msg.role === 'user' ? 'flex flex-col items-end' : ''}`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs md:text-[13px] leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-zinc-200 dark:bg-[#262630] text-zinc-900 dark:text-zinc-100'
                        : msg.error
                          ? 'bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300'
                          : 'bg-zinc-100 dark:bg-[#1B1B22] text-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    {msg.contextTitle && (
                      <div className="text-[10px] text-zinc-500 mb-1">
                        Context: {msg.contextTitle}
                      </div>
                    )}
                    {msg.content}
                  </div>
                  {msg.role === 'assistant' && !msg.error && (
                    <div className="flex items-center gap-3 px-1 text-[10px] text-zinc-500">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(msg.content);
                          showToast('AI reply copied');
                        }}
                        className="inline-flex items-center gap-1 hover:text-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                      {msg.model && <span>{msg.model}</span>}
                      {msg.usage?.totalTokens && (
                        <span className="tabular-nums">{msg.usage.totalTokens} tokens</span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="p-3 rounded-2xl bg-zinc-100 dark:bg-[#1B1B22] text-xs text-zinc-500 animate-pulse w-40">
                Thinking...
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Context Bar & Composer */}
          <div className="p-3 border-t border-zinc-200 dark:border-white/[0.07] space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <label className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachPageContext}
                  onChange={(e) => setAttachPageContext(e.target.checked)}
                  className="accent-[var(--ifie-accent)]"
                />
                <span className="truncate max-w-[230px]">
                  {isInternal ? 'Include pasted snippet' : `Page context: ${activeTab.title}`}
                </span>
              </label>
            </div>

            {attachPageContext && (
              <input
                type="text"
                value={selectedSnippet}
                onChange={(e) => setSelectedSnippet(e.target.value)}
                placeholder="Optional: paste selected text to explain or translate..."
                className="w-full h-8 px-2.5 rounded-lg bg-zinc-100 dark:bg-[#1D1D24] text-[11px] text-zinc-800 dark:text-zinc-200 focus:outline-none"
              />
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPrompt();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask anything..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-zinc-100 dark:bg-[#1F1F27] border border-zinc-200 dark:border-white/[0.08] text-xs md:text-sm focus:outline-none focus:border-[var(--ifie-accent)] min-w-0"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white disabled:opacity-40 shrink-0"
                style={{ backgroundColor: 'var(--ifie-accent)' }}
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </>
      )}
    </aside>
  );
}
