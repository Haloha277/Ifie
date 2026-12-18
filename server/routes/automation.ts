import { Router } from 'express';
import { extractPageContent } from '../services/pageExtractor.ts';
import { safeFetchExternal } from '../services/ssrfGuard.ts';

export const automationRouter = Router();

export type AutomationActionType =
  | 'navigate'
  | 'read_page'
  | 'find_elements'
  | 'click_element'
  | 'type_text'
  | 'fill_form'
  | 'scroll'
  | 'wait'
  | 'capture_snapshot';

interface AutomationStepRequest {
  id: string;
  action: AutomationActionType;
  targetUrl?: string;
  selector?: string;
  value?: string;
  waitMs?: number;
  approved?: boolean;
}

const MUTATING_ACTIONS = new Set<AutomationActionType>([
  'click_element',
  'type_text',
  'fill_form',
  'navigate',
]);

const FORBIDDEN_SECURITY_KEYWORDS = [
  'captcha',
  'recaptcha',
  'hcaptcha',
  'turnstile',
  'bypass-auth',
  'bypass_login',
  'password',
  '2fa',
  'otp',
];

function containsSecurityBypassIntent(step: AutomationStepRequest): boolean {
  const combined = `${step.selector || ''} ${step.value || ''} ${step.targetUrl || ''}`.toLowerCase();
  return FORBIDDEN_SECURITY_KEYWORDS.some((kw) => combined.includes(kw));
}

automationRouter.post('/execute', async (req, res) => {
  const step = req.body?.step as AutomationStepRequest | undefined;
  const activeUrl = typeof req.body?.activeUrl === 'string' ? req.body.activeUrl : '';
  const permissions = (req.body?.permissions || {}) as {
    allowRead?: boolean;
    allowInteract?: boolean;
    allowNavigate?: boolean;
    allowSnapshot?: boolean;
  };

  if (!step || !step.action) {
    res.status(400).json({ ok: false, error: 'Automation step is required' });
    return;
  }

  if (containsSecurityBypassIntent(step)) {
    res.status(403).json({
      ok: false,
      blockedByPolicy: true,
      error:
        'Automation blocked: IFIE does not permit interacting with password fields, 2FA/OTP tokens, or bypassing CAPTCHAs and authentication controls.',
    });
    return;
  }

  if (MUTATING_ACTIONS.has(step.action) && !step.approved) {
    res.status(428).json({
      ok: false,
      requiresConfirmation: true,
      error: `Action "${step.action}" requires explicit user confirmation before execution.`,
    });
    return;
  }

  if ((step.action === 'read_page' || step.action === 'find_elements') && !permissions.allowRead) {
    res.status(403).json({ ok: false, error: 'Permission denied: Page reading is disabled.' });
    return;
  }
  if (
    (step.action === 'click_element' || step.action === 'type_text' || step.action === 'fill_form' || step.action === 'scroll') &&
    !permissions.allowInteract
  ) {
    res.status(403).json({ ok: false, error: 'Permission denied: Page interaction is disabled.' });
    return;
  }
  if (step.action === 'navigate' && !permissions.allowNavigate) {
    res.status(403).json({ ok: false, error: 'Permission denied: Automated navigation is disabled.' });
    return;
  }
  if (step.action === 'capture_snapshot' && !permissions.allowSnapshot) {
    res.status(403).json({ ok: false, error: 'Permission denied: Page snapshot capture is disabled.' });
    return;
  }

  const startedAt = Date.now();
  const target = step.targetUrl || activeUrl;

  try {
    if (step.action === 'wait') {
      const clampedMs = Math.min(Math.max(Number(step.waitMs || 500), 100), 5000);
      await new Promise((resolve) => setTimeout(resolve, clampedMs));
      res.json({
        ok: true,
        action: step.action,
        durationMs: Date.now() - startedAt,
        summary: `Waited ${clampedMs} ms`,
      });
      return;
    }

    if (step.action === 'scroll') {
      res.json({
        ok: true,
        action: step.action,
        durationMs: Date.now() - startedAt,
        summary: `Dispatched viewport scroll (${step.value || 'down 400px'})`,
        clientInstruction: { type: 'scroll', value: step.value || '400' },
      });
      return;
    }

    if (!target || target.startsWith('ifie://')) {
      res.status(400).json({
        ok: false,
        error: 'An external HTTP/HTTPS URL must be loaded for remote page automation.',
      });
      return;
    }

    const { response, finalUrl } = await safeFetchExternal(target, { timeoutMs: 9000 });
    const html = (await response.text()).slice(0, 1024 * 1024);
    const extracted = extractPageContent(html, finalUrl, response.headers);

    if (step.action === 'navigate') {
      res.json({
        ok: true,
        action: step.action,
        durationMs: Date.now() - startedAt,
        summary: `Validated and prepared navigation to ${finalUrl}`,
        data: { url: finalUrl, title: extracted.title, frameAllowed: extracted.frameAllowed },
      });
      return;
    }

    if (step.action === 'read_page' || step.action === 'capture_snapshot') {
      res.json({
        ok: true,
        action: step.action,
        durationMs: Date.now() - startedAt,
        summary: `Extracted ${extracted.wordCount} words, ${extracted.headings.length} headings, ${extracted.links.length} links from ${extracted.title}`,
        data: extracted,
      });
      return;
    }

    if (step.action === 'find_elements') {
      const query = (step.selector || '').trim().toLowerCase();
      const matchedLinks = extracted.links.filter(
        (l) => !query || l.text.toLowerCase().includes(query) || l.href.toLowerCase().includes(query),
      );
      const matchedHeadings = extracted.headings.filter(
        (h) => !query || h.text.toLowerCase().includes(query),
      );
      const matchedFields = extracted.forms.flatMap((f) =>
        f.fields.filter(
          (fld) =>
            !query ||
            fld.name.toLowerCase().includes(query) ||
            (fld.placeholder || '').toLowerCase().includes(query),
        ),
      );

      res.json({
        ok: true,
        action: step.action,
        durationMs: Date.now() - startedAt,
        summary: `Found ${matchedLinks.length} links, ${matchedHeadings.length} headings, ${matchedFields.length} form inputs matching "${step.selector || '*'}"`,
        data: {
          links: matchedLinks.slice(0, 20),
          headings: matchedHeadings.slice(0, 20),
          inputs: matchedFields.slice(0, 20),
        },
      });
      return;
    }

    if (step.action === 'click_element') {
      const query = (step.selector || '').trim().toLowerCase();
      const match = extracted.links.find(
        (l) => l.text.toLowerCase().includes(query) || l.href.toLowerCase().includes(query),
      );
      if (!match) {
        res.status(404).json({
          ok: false,
          error: `No clickable link matched selector "${step.selector || ''}" on ${finalUrl}`,
        });
        return;
      }
      res.json({
        ok: true,
        action: step.action,
        durationMs: Date.now() - startedAt,
        summary: `Resolved link "${match.text}" -> ${match.href}`,
        data: { navigateTo: match.href, label: match.text },
      });
      return;
    }

    if (step.action === 'type_text' || step.action === 'fill_form') {
      const availableForms = extracted.forms.filter((f) => !f.hasPasswordField);
      if (availableForms.length === 0) {
        res.status(422).json({
          ok: false,
          error: 'No non-sensitive HTML forms found on the target page.',
        });
        return;
      }
      const targetForm = availableForms[0];
      res.json({
        ok: true,
        action: step.action,
        durationMs: Date.now() - startedAt,
        summary: `Prepared input "${step.selector || targetForm.fields[0]?.name || 'field'}" on non-auth form (${targetForm.method} ${targetForm.action})`,
        data: { form: targetForm, stagedValue: step.value || '' },
      });
      return;
    }

    res.status(400).json({ ok: false, error: 'Unsupported automation action' });
  } catch (err) {
    res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Automation step failed',
      durationMs: Date.now() - startedAt,
    });
  }
});
