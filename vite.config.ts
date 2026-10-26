import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const appVersion = randomUUID();
const versionJson = JSON.stringify({ version: appVersion });

// https://vite.dev/config/
export default defineConfig({
  build: { manifest: true },
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion) },
  plugins: [react(), {
    name: 'anordesk-app-version',
    configurePreviewServer(server) {
      server.middlewares.use((request, _response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        const output = resolve(server.config.root, server.config.build.outDir);
        if (url.pathname !== '/' && !/^\/(api|media|ws)(\/|$)/.test(url.pathname) && !existsSync(resolve(output, `.${url.pathname}`))) {
          request.url = '/app-shell.html' + url.search;
        }
        next();
      });
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'app-version.json', source: versionJson }); },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/app-version.json') return next();
        response.setHeader('Content-Type', 'application/json');
        response.setHeader('Cache-Control', 'no-store');
        response.end(versionJson);
      });
    },
  }],
  server: { proxy: { '/ws': { target: 'ws://127.0.0.1:8000', ws: true }, '/api': 'http://127.0.0.1:8000', '/media': 'http://127.0.0.1:8000' } },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
});
