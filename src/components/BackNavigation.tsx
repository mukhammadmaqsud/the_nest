import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BackStack } from '@/lib/backStack';
import { BackContext } from '@/lib/useBackLayer';

export function BackNavigationProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [stack] = useState(() => new BackStack({
    read: () => ({ path: window.location.pathname, url: window.location.pathname + window.location.search + window.location.hash, state: window.history.state?.usr, index: window.history.state?.idx }),
    write: (url, state, replace) => navigate(url, { state, replace }),
    go: delta => navigate(delta),
  }, crypto.randomUUID()));
  useLayoutEffect(() => { stack.rendered(pathname); }, [pathname, stack]);
  useEffect(() => {
    const pop = () => stack.popped();
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing && stack.back()) event.preventDefault();
    };
    window.addEventListener('popstate', pop);
    document.addEventListener('keydown', escape);
    stack.reconcile();
    return () => { window.removeEventListener('popstate', pop); document.removeEventListener('keydown', escape); };
  }, [stack]);
  return <BackContext.Provider value={stack}>{children}</BackContext.Provider>;
}
