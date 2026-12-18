import { Capacitor } from '@capacitor/core';
import { AndroidWebViewAdapter } from './AndroidWebViewAdapter';
import type { BrowserEngineAdapter } from './BrowserEngineAdapter';
import { WebBrowserAdapter } from './WebBrowserAdapter';



let cachedAdapter: BrowserEngineAdapter | null = null;

export function isAndroidNativeRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getBrowserEngine(): BrowserEngineAdapter {
  if (cachedAdapter) return cachedAdapter;
  cachedAdapter = isAndroidNativeRuntime()
    ? new AndroidWebViewAdapter()
    : new WebBrowserAdapter();
  return cachedAdapter;
}
