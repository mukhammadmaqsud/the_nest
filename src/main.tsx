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

createRoot(rootEl).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
);
