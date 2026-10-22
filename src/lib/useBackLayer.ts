import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { BackStack } from './backStack';
import { useLocation } from 'react-router-dom';

export const BackContext = createContext<BackStack | null>(null);

export function useBackLayer(enabled: boolean, onBack: () => void | boolean, priority = 100) {
  const stack = useContext(BackContext);
  const { pathname } = useLocation();
  const id = useId();
  const action = useRef(onBack);
  useLayoutEffect(() => { action.current = onBack; }, [onBack]);
  useEffect(() => {
    if (!enabled || !stack) return;
    return stack.register(id, priority, () => action.current(), pathname);
  }, [enabled, id, pathname, priority, stack]);
}
