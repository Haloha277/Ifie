import {
  AlertTriangle,
  Bot,
  Check,
  Play,
  ShieldAlert,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  type ClientAutomationAction,
  executeAutomationStep,
} from '../../services/automationClient';
import { useBrowserStore } from '../../stores/useBrowserStore';
import { isInternalUrl } from '../../utils/url';

const ACTIONS: Array<{
  id: ClientAutomationAction;
  label: string;
  requiresApproval: boolean;
}> = [
  { id: 'read_page', label: 'Read Page Content', requiresApproval: false },
  { id: 'find_elements', label: 'Find Elements (Links / Headings / Forms)', requiresApproval: false },
  { id: 'capture_snapshot', label: 'Capture Offline Snapshot', requiresApproval: false },
  { id: 'navigate', label: 'Navigate to URL', requiresApproval: true },
  { id: 'click_element', label: 'Click Matched Link', requiresApproval: true },
  { id: 'type_text', label: 'Stage Form Input Text', requiresApproval: true },
  { id: 'fill_form', label: 'Map Non-Auth Form Fields', requiresApproval: true },
  { id: 'scroll', label: 'Scroll Viewport', requiresApproval: false },
  { id: 'wait', label: 'Wait Delay (ms)', requiresApproval: false },
];

export function AutomationPanel({ embedded = false }: { embedded?: boolean }) {
  const open = useBrowserStore((s) => s.automationDrawerOpen);
  const tabs = useBrowserStore((s) => s.tabs);
  const activeTabId = useBrowserStore((s) => s.activeTabId);
  const permissions = useBrowserStore((s) => s.automationPermissions);
  const logs = useBrowserStore((s) => s.automationLogs);
  const running = useBrowserStore((s) => s.automationRunning);

  const setUiOverlay = useBrowserStore((s) => s.setUiOverlay);
  const updateAutomationPermissions = useBrowserStore((s) => s.updateAutomationPermissions);
  const appendAutomationLog = useBrowserStore((s) => s.appendAutomationLog);
  const clearAutomationLogs = useBrowserStore((s) => s.clearAutomationLogs);
  const setAutomationRunning = useBrowserStore((s) => s.setAutomationRunning);
  const navigateTo = useBrowserStore((s) => s.navigateTo);
  const saveCurrentPageOffline = useBrowserStore((s) => s.saveCurrentPageOffline);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const [action, setAction] = useState<ClientAutomationAction>('read_page');
  const [targetUrl, setTargetUrl] = useState('');
  const [selector, setSelector] = useState('');
  const [value, setValue] = useState('');
  const [pendingApproval, setPendingApproval] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  if (!embedded && !open) return null;

  const selectedMeta = ACTIONS.find((a) => a.id === action)!;
  const effectiveUrl = targetUrl.trim() || (isInternalUrl(activeTab.url) ? '' : activeTab.url);

  const runStep = async (approved: boolean) => {
    if (selectedMeta.requiresApproval && !approved) {
      setPendingApproval(true);
      appendAutomationLog({
        action,
        target: effectiveUrl || selector || 'active tab',
        status: 'pending_approval',
        detail: 'Waiting for explicit user confirmation.',
      });
      return;
    }

    setPendingApproval(false);
    setAutomationRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await executeAutomationStep({
        step: {
          id: crypto.randomUUID(),
          action,
          targetUrl: effectiveUrl || undefined,
          selector: selector.trim() || undefined,
          value: value.trim() || undefined,
          waitMs: action === 'wait' ? Number(value || 800) : undefined,
          approved,
        },
        activeUrl: activeTab.url,
        tabId: activeTab.id,
        permissions,
        signal: controller.signal,
      });

      if (!res.ok) {
        appendAutomationLog({
          action,
          target: effectiveUrl || selector || activeTab.url,
          status: res.blockedByPolicy ? 'blocked' : 'error',
          detail: res.error || 'Step failed',
          durationMs: res.durationMs,
        });
        return;
      }

      appendAutomationLog({
        action,
        target: effectiveUrl || selector || activeTab.url,
        status: 'success',
        detail: res.summary || 'Completed',
        durationMs: res.durationMs,
      });

      if (action === 'navigate' && effectiveUrl) {
        await navigateTo(effectiveUrl);
      } else if (action === 'click_element' && res.data && typeof res.data === 'object') {
        const nav = (res.data as { navigateTo?: string }).navigateTo;
        if (nav) await navigateTo(nav);
      } else if (action === 'capture_snapshot' && !isInternalUrl(activeTab.url)) {
        await saveCurrentPageOffline();
      }
    } catch (err) {
      appendAutomationLog({
        action,
        target: effectiveUrl || activeTab.url,
        status: 'error',
        detail:
          err instanceof DOMException && err.name === 'AbortError'
            ? 'Stopped by user'
            : err instanceof Error
              ? err.message
              : 'Execution failed',
      });
    } finally {
      abortRef.current = null;
      setAutomationRunning(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setPendingApproval(false);
    setAutomationRunning(false);
  };

  const content = (
    <div className="flex-1 overflow-y-auto p-4 space-y-5">
      {/* Security Guarantee Notice */}
      <div className="p-3 rounded-xl bg-zinc-100 dark:bg-[#1C1C24] border border-zinc-200 dark:border-white/[0.07] text-xs space-y-1">
        <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
          <span>Permission-Gated Automation</span>
        </div>
        <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
          Mutating actions require explicit confirmation. Password inputs, 2FA tokens, and CAPTCHA/login bypasses are strictly blocked.
        </p>
      </div>

      {/* Permissions Matrix */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Active Permissions
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          {(
            [
              { key: 'allowRead', label: 'Read Page' },
              { key: 'allowInteract', label: 'Interact / Forms' },
              { key: 'allowNavigate', label: 'Navigate URL' },
              { key: 'allowSnapshot', label: 'Snapshots' },
            ] as const
          ).map((perm) => (
            <label
              key={perm.key}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-100 dark:bg-[#1B1B22] cursor-pointer"
            >
              <span>{perm.label}</span>
              <input
                type="checkbox"
                checked={permissions[perm.key]}
                onChange={(e) =>
                  updateAutomationPermissions({ [perm.key]: e.target.checked })
                }
                className="accent-[var(--ifie-accent)]"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Step Builder */}
      <div className="space-y-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.08]">
        <div>
          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            Automation Action
          </label>
          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value as ClientAutomationAction);
              setPendingApproval(false);
            }}
            className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#22222B] border border-zinc-200 dark:border-white/[0.08] text-xs"
          >
            {ACTIONS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            Target URL (defaults to active tab)
          </label>
          <input
            type="text"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder={isInternalUrl(activeTab.url) ? 'https://en.wikipedia.org' : activeTab.url}
            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#22222B] border border-zinc-200 dark:border-white/[0.08] text-xs"
          />
        </div>

        {(action === 'find_elements' ||
          action === 'click_element' ||
          action === 'type_text' ||
          action === 'fill_form') && (
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Selector / Link Text / Field Name
            </label>
            <input
              type="text"
              value={selector}
              onChange={(e) => setSelector(e.target.value)}
              placeholder="e.g. search, documentation, next"
              className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#22222B] border border-zinc-200 dark:border-white/[0.08] text-xs"
            />
          </div>
        )}

        {(action === 'type_text' ||
          action === 'fill_form' ||
          action === 'scroll' ||
          action === 'wait') && (
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              {action === 'wait' ? 'Duration (ms)' : 'Value'}
            </label>
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={action === 'wait' ? '800' : 'Input value'}
              className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#22222B] border border-zinc-200 dark:border-white/[0.08] text-xs"
            />
          </div>
        )}

        {pendingApproval ? (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Confirm execution of <strong>{selectedMeta.label}</strong> on{' '}
                <code className="font-mono-code">{effectiveUrl || 'active page'}</code>?
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void runStep(true)}
                className="flex-1 h-9 rounded-lg text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                style={{ backgroundColor: 'var(--ifie-accent)' }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve & Run</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingApproval(false)}
                className="px-3 h-9 rounded-lg bg-zinc-200 dark:bg-white/10 text-xs font-medium"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => void runStep(false)}
              className="flex-1 h-10 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              style={{ backgroundColor: 'var(--ifie-accent)' }}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Running...' : 'Execute Step'}</span>
            </button>
            {running && (
              <button
                type="button"
                onClick={handleStop}
                className="px-3.5 h-10 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Operation Logs */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Operation Logs ({logs.length})
          </span>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={clearAutomationLogs}
              className="text-xs text-zinc-500 hover:text-rose-500 inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 text-center">
            No automation operations executed yet.
          </p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-zinc-100/80 dark:bg-[#191920] border border-zinc-200 dark:border-white/[0.06] space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-code font-semibold text-zinc-800 dark:text-zinc-100">
                    {log.action}
                  </span>
                  <span
                    className={`font-medium ${
                      log.status === 'success'
                        ? 'text-emerald-500'
                        : log.status === 'blocked' || log.status === 'error'
                          ? 'text-rose-500'
                          : 'text-amber-500'
                    }`}
                  >
                    {log.status}
                    {log.durationMs !== undefined ? ` · ${log.durationMs}ms` : ''}
                  </span>
                </div>
                <p className="text-zinc-600 dark:text-zinc-400 break-words">{log.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div className="h-full overflow-y-auto p-4 md:p-8 bg-zinc-50 dark:bg-[#0F0F12]">
        <div className="max-w-3xl mx-auto">
          <h1 className="font-display text-2xl font-bold mb-4">Browser Automation</h1>
          <div className="rounded-2xl bg-white dark:bg-[#141419] border border-zinc-200 dark:border-white/[0.08]">
            {content}
          </div>
        </div>
      </div>
    );
  }

  return (
    <aside
      aria-label="Browser Automation"
      className="no-print fixed inset-0 z-40 md:static md:w-[370px] shrink-0 flex flex-col bg-white dark:bg-[#141419] border-l border-zinc-200 dark:border-white/[0.08]"
    >
      <header className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-white/[0.07]">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4" style={{ color: 'var(--ifie-accent)' }} />
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Browser Automation
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setUiOverlay('automationDrawerOpen', false)}
          aria-label="Close Automation"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.07]"
        >
          <X className="w-4 h-4" />
        </button>
      </header>
      {content}
    </aside>
  );
}
