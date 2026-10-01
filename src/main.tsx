import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initTheme } from './store/useThemeStore';
import App from './App.tsx';
import './styles/globals.css';

// Apply accent CSS variables before first render (prevents FOUC)
initTheme();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element not found');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
