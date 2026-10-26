import { language } from './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { initTheme } from './store/useThemeStore';
import App from './App.tsx';
import './styles/globals.css';
import './styles/mobile.css';
import './styles/workspace.css';
import { useAuthStore } from './store/useAuthStore';
import { captureAppRuntime, registerAppWorker } from './lib/appRuntime';
import { listenForAppInstall } from './lib/appInstall';

// Apply accent CSS variables before first render (prevents FOUC)
document.documentElement.lang = language;
initTheme();
captureAppRuntime();
listenForAppInstall();
registerAppWorker();
void useAuthStore.getState().initialize();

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
// The public root stays public even when an OS opens it in an installed window.
// Private app entries use their separate shell and never import the landing.
if (window.location.pathname === '/' && document.getElementById('landing-static')) {
  void import('./modules/landing/LandingPage').then(mount).catch(() => {
    // Keep readable HTML and real navigation links if this chunk is unavailable.
  });
} else mount();
