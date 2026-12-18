import { useEffect } from 'react';
import { useBrowserStore } from '../stores/useBrowserStore';

export function useKeyboardShortcuts(onFocusAddressBar: () => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const store = useBrowserStore.getState();

      if (e.key === 'Escape') {
        if (store.searchOverlayOpen) store.setUiOverlay('searchOverlayOpen', false);
        else if (store.pageMenuOpen) store.setUiOverlay('pageMenuOpen', false);
        else if (store.quickMenuOpen) store.setUiOverlay('quickMenuOpen', false);
        else if (store.findInPageOpen) store.setUiOverlay('findInPageOpen', false);
        else if (store.tabManagerOpen) store.setUiOverlay('tabManagerOpen', false);
        else if (store.clearDataModalOpen) store.setUiOverlay('clearDataModalOpen', false);
        return;
      }

      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'l') {
        e.preventDefault();
        onFocusAddressBar();
      } else if (key === 't' && e.shiftKey) {
        e.preventDefault();
        store.restoreClosedTab();
      } else if (key === 't') {
        e.preventDefault();
        store.createTab();
      } else if (key === 'w') {
        e.preventDefault();
        store.closeTab(store.activeTabId);
      } else if (key === 'f') {
        e.preventDefault();
        store.setUiOverlay('findInPageOpen', !store.findInPageOpen);
      } else if (key === 'r') {
        e.preventDefault();
        void store.reloadTab();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onFocusAddressBar]);
}
