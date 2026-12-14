import { language } from './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { initTheme } from './store/useThemeStore';
import { applySeasonToDom } from './lib/season';
import App from './App.tsx';
import './styles/globals.css';
import './styles/mobile.css';
import './styles/workspace.css';
import './styles/season.css';
import { useAuthStore } from './store/useAuthStore';
import { captureAppRuntime, isInstalledApp, registerAppWorker } from './lib/appRuntime';
import { installAppViewport } from './lib/appViewport';
import { listenForAppInstall } from './lib/appInstall';
import { capturePasswordResetEntry } from './lib/passwordResetEntry';

// Apply accent CSS variables before first render (prevents FOUC)
document.documentElement.lang = language;
initTheme();
applySeasonToDom();
capturePasswordResetEntry();
window.addEventListener('hashchange', capturePasswordResetEntry);
captureAppRuntime();
const stopAppViewport = installAppViewport();
if (import.meta.hot) import.meta.hot.dispose(stopAppViewport);
listenForAppInstall();
registerAppWorker();
void useAuthStore.getState().initialize();
const refreshConnectivity = () => {
  const state = useAuthStore.getState();
  if (state.offlineSession || (navigator.onLine === false && state.isAuthenticated)) void state.initialize();
};
window.addEventListener('online', refreshConnectivity);
window.addEventListener('offline', refreshConnectivity);
window.addEventListener('pageshow', refreshConnectivity);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshConnectivity(); });

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element not found');

const mount = () => createRoot(rootEl).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
);

// Keep the styled, prerendered public page visible until its interactive module is ready.
// Installed windows never preload or display the public landing.
// Private app entries use their separate shell and never import the landing.
if (window.location.pathname === '/' && !isInstalledApp() && document.getElementById('landing-static')) {
  rootEl.dataset.landingPrerendered = 'true';
  void import('./modules/landing/LandingPage').then(mount).catch(() => {
    // Keep readable HTML and real navigation links if this chunk is unavailable.
  });
} else mount();
