import { useSyncExternalStore } from 'react';
import { appInstall } from './appInstall';
import { useInstalledApp } from './useInstalledApp';

export function useAppInstall() {
  const state = useSyncExternalStore(appInstall.subscribe, appInstall.getSnapshot, appInstall.getServerSnapshot);
  const inApp = useInstalledApp();
  return { ...state, installed: state.installed || inApp, install: appInstall.install };
}
