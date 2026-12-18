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
  permissions: AutomationPermissions;
  signal?: AbortSignal;
}): Promise<AutomationExecuteResponse> {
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
