import { getAndroidWebViewPlugin } from '../engines/AndroidWebViewAdapter';
import type { AutomationPermissions } from '../types/browser';

export type ClientAutomationAction =
  | 'navigate'
  | 'read_page'
  | 'find_elements'
  | 'click_element'
  | 'type_text'
  | 'fill_form'
  | 'scroll'
  | 'wait'
  | 'capture_snapshot';

export interface AutomationStepInput {
  id: string;
  action: ClientAutomationAction;
  targetUrl?: string;
  selector?: string;
  value?: string;
  waitMs?: number;
  approved?: boolean;
}

export interface AutomationExecuteResponse {
  ok: boolean;
  action?: string;
  durationMs?: number;
  summary?: string;
  requiresConfirmation?: boolean;
  blockedByPolicy?: boolean;
  data?: unknown;
  clientInstruction?: { type: string; value: string };
  error?: string;
}

export async function executeAutomationStep(params: {
  step: AutomationStepInput;
  activeUrl: string;
  tabId: string;
  permissions: AutomationPermissions;
  signal?: AbortSignal;
}): Promise<AutomationExecuteResponse> {
  const nativePlugin = getAndroidWebViewPlugin();
  if (nativePlugin) {
    if (params.signal?.aborted) throw new DOMException('Stopped by user', 'AbortError');
    return nativePlugin.executeAutomationStep({
      tabId: params.tabId,
      action: params.step.action,
      targetUrl: params.step.targetUrl,
      selector: params.step.selector,
      value: params.step.value,
      waitMs: params.step.waitMs,
      approved: params.step.approved,
      permissions: params.permissions,
    });
  }
  const res = await fetch('/api/automation/execute', {
    method: 'POST',
    signal: params.signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      step: params.step,
      activeUrl: params.activeUrl,
      permissions: params.permissions,
    }),
  });
  return (await res.json()) as AutomationExecuteResponse;
}
