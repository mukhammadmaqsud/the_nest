import { isInstalledApp, watchAppRuntime } from './appRuntime';

export const webViewport = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
const appViewport = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

// A desktop UA is not evidence of desktop hardware: Android can inherit Chrome's
// per-site desktop preference. Use touch + physical screen for the phone hint.
export function installedViewportContent() {
  const screenWidth = window.screen.width;
  const screenHeight = window.screen.height;
  const phone = window.navigator.maxTouchPoints > 0 && Math.min(screenWidth, screenHeight) > 0 && Math.min(screenWidth, screenHeight) < 600;
  return phone
    ? appViewport.replace('width=device-width', `width=${Math.round(screenWidth)}`)
    : appViewport;
}

// Install before React mounts, including auth and OAuth callbacks. Browser pages
// retain their normal viewport and zoom. Native accessibility settings may still
// override a website's requested viewport restrictions.
export function installAppViewport() {
  const root = document.documentElement;
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const original = viewport?.content || webViewport;
  const blockGesture = (event: Event) => { if (event.cancelable) event.preventDefault(); };
  const touch = (event: TouchEvent) => { if (event.touches.length > 1) blockGesture(event); };
  const wheel = (event: WheelEvent) => { if (event.ctrlKey || event.metaKey) blockGesture(event); };
  const keyboard = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '0', 'Add', 'Subtract'].includes(event.key)) blockGesture(event); };
  const gestures = ['gesturestart', 'gesturechange', 'gestureend'];
  let active = false;
  const removeGestures = () => {
    document.removeEventListener('touchstart', touch);
    document.removeEventListener('touchmove', touch);
    document.removeEventListener('wheel', wheel);
    document.removeEventListener('keydown', keyboard);
    gestures.forEach(name => document.removeEventListener(name, blockGesture));
    active = false;
  };
  const update = () => {
    const installed = isInstalledApp();
    if (installed) root.dataset.appRuntime = 'installed';
    else delete root.dataset.appRuntime;
    const content = installed ? installedViewportContent() : original;
    if (viewport && viewport.content !== content) viewport.content = content;
    if (installed && !active) {
      document.addEventListener('touchstart', touch, { passive: false });
      document.addEventListener('touchmove', touch, { passive: false });
      document.addEventListener('wheel', wheel, { passive: false });
      document.addEventListener('keydown', keyboard);
      gestures.forEach(name => document.addEventListener(name, blockGesture, { passive: false }));
      active = true;
    } else if (!installed && active) removeGestures();
  };
  update();
  const stop = watchAppRuntime(update);
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  return () => {
    stop();
    window.removeEventListener('resize', update);
    window.removeEventListener('orientationchange', update);
    removeGestures();
    delete root.dataset.appRuntime;
    if (viewport) viewport.content = original;
  };
}
