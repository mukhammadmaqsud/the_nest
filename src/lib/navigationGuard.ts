type NavigationProceed = () => void;
type NavigationGuard = (proceed: NavigationProceed) => boolean;

let activeGuard: NavigationGuard | null = null;

export function registerNavigationGuard(guard: NavigationGuard) {
  activeGuard = guard;
  return () => {
    if (activeGuard === guard) activeGuard = null;
  };
}

export function confirmNavigation(proceed: NavigationProceed): boolean {
  if (activeGuard) {
    const intercepted = activeGuard(proceed);
    if (intercepted) return false;
  }
  proceed();
  return true;
}
