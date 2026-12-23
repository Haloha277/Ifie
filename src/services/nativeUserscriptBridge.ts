import { Capacitor, registerPlugin } from '@capacitor/core';
import type { UserscriptRecord, UserscriptSettings, UserscriptSourceOrigin } from '../types/userscript';
import { parseUserscriptMetadata } from './userscriptParser';

interface NativeScriptEntity {
  id: string;
  name: string;
  namespace: string;
  version: string;
  enabled: boolean;
  sourceCode: string;
  createdAt: number;
  updatedAt: number;
  lastRunAt?: number;
  runCount: number;
  sourceOrigin: string;
}

export interface NativeUserscriptHttpResult {
  ok: boolean;
  status: number;
  statusText: string;
  finalUrl: string;
  contentType: string;
  responseHeaders: string;
  responseText: string;
  base64?: string;
  error?: string;
  timedOut?: boolean;
}

interface NativeUserscriptPlugin {
  listScripts(): Promise<{ scripts: NativeScriptEntity[] }>;
  saveScript(options: { id?: string; sourceCode: string; enabled: boolean; sourceOrigin: string }): Promise<NativeScriptEntity>;
  setEnabled(options: { id: string; enabled: boolean }): Promise<void>;
  deleteScript(options: { id: string }): Promise<void>;
  setSettings(options: Pick<UserscriptSettings, 'globalEnabled' | 'enableInjection' | 'enforceHttpsOnly' | 'routeConsoleToGmLog'>): Promise<void>;
  xmlHttpRequest(options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    data?: string | null;
    timeout?: number;
    responseType?: string;
    httpsOnly?: boolean;
  }): Promise<NativeUserscriptHttpResult>;
}

const nativeUserscripts = registerPlugin<NativeUserscriptPlugin>('IfieUserscript');

export function isAndroidNativeUserscripts(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function saveNativeUserscript(script: Pick<UserscriptRecord, 'id' | 'sourceCode' | 'enabled' | 'sourceOrigin'>): Promise<void> {
  if (!isAndroidNativeUserscripts()) return;
  await nativeUserscripts.saveScript({
    id: script.id,
    sourceCode: script.sourceCode,
    enabled: script.enabled,
    sourceOrigin: script.sourceOrigin,
  });
}

export async function setNativeUserscriptEnabled(id: string, enabled: boolean): Promise<void> {
  if (isAndroidNativeUserscripts()) await nativeUserscripts.setEnabled({ id, enabled });
}

export async function deleteNativeUserscript(id: string): Promise<void> {
  if (isAndroidNativeUserscripts()) await nativeUserscripts.deleteScript({ id });
}

export async function setNativeUserscriptSettings(settings: UserscriptSettings): Promise<void> {
  if (!isAndroidNativeUserscripts()) return;
  await nativeUserscripts.setSettings({
    globalEnabled: settings.globalEnabled,
    enableInjection: settings.enableInjection,
    enforceHttpsOnly: settings.enforceHttpsOnly,
    routeConsoleToGmLog: settings.routeConsoleToGmLog,
  });
}

export async function syncNativeUserscripts(localScripts: UserscriptRecord[]): Promise<UserscriptRecord[] | null> {
  if (!isAndroidNativeUserscripts()) return null;
  const result = await nativeUserscripts.listScripts();
  if (!result.scripts.length) {
    for (const script of localScripts) await saveNativeUserscript(script);
    return null;
  }

  const nativeIds = new Set(result.scripts.map((script) => script.id));
  const missingLocalScripts = localScripts.filter((script) => !nativeIds.has(script.id));
  for (const script of missingLocalScripts) await saveNativeUserscript(script);

  const nativeRecords = result.scripts.map((script) => {
    const metadata = parseUserscriptMetadata(script.sourceCode);
    return {
      id: script.id,
      name: script.name || metadata.name,
      namespace: script.namespace || metadata.namespace,
      version: script.version || metadata.version,
      enabled: script.enabled,
      metadata,
      sourceCode: script.sourceCode,
      createdAt: script.createdAt,
      updatedAt: script.updatedAt,
      lastRunAt: script.lastRunAt ?? null,
      runCount: script.runCount,
      sourceOrigin: (script.sourceOrigin || 'manual') as UserscriptSourceOrigin,
    };
  });
  return [...nativeRecords, ...missingLocalScripts];
}

export async function nativeUserscriptRequest(options: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  data?: string | null;
  timeout?: number;
  responseType?: string;
  httpsOnly?: boolean;
}): Promise<NativeUserscriptHttpResult> {
  if (!isAndroidNativeUserscripts()) throw new Error('Native userscript bridge is unavailable');
  return nativeUserscripts.xmlHttpRequest(options);
}
