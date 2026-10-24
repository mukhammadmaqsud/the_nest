import { useSyncExternalStore } from 'react';
import { isInstalledApp, watchAppRuntime } from './appRuntime';

export const useInstalledApp = () => useSyncExternalStore(watchAppRuntime, isInstalledApp, () => false);
