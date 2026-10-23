import { useSyncExternalStore } from 'react';
import { createAppUpdates, fetchAppVersion } from '@/lib/appUpdates';
import { flushPendingEditor, flushWorkspace } from '@/lib/workspaceFlush';
import { hasUnsavedRubyWork } from './useRubyStore';

export const appUpdates = createAppUpdates({
  currentVersion: import.meta.env.VITE_APP_VERSION as string,
  fetchVersion: fetchAppVersion,
  beforeReload: async () => {
    const guard = () => { if (hasUnsavedRubyWork() || document.querySelector('[data-app-unsaved="true"]')) throw new Error('unsaved'); };
    guard();
    await flushWorkspace();
    flushPendingEditor();
    guard();
  },
  reload: () => window.location.reload(),
});

export const useAppUpdates = () => useSyncExternalStore(appUpdates.subscribe, appUpdates.getSnapshot);
