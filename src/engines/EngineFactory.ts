import { AndroidWebViewAdapter } from './AndroidWebViewAdapter';
import type { BrowserEngineAdapter } from './BrowserEngineAdapter';
import { WebBrowserAdapter } from './WebBrowserAdapter';

interface CapacitorRuntimeWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
}

let cachedAdapter: BrowserEngineAdapter | null = null;

export function isAndroidNativeRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorRuntimeWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android');
}

export function getBrowserEngine(): BrowserEngineAdapter {
  if (cachedAdapter) return cachedAdapter;
  cachedAdapter = isAndroidNativeRuntime()
    ? new AndroidWebViewAdapter()
    : new WebBrowserAdapter();
  return cachedAdapter;
}
