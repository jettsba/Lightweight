import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const API = process.env.API_ORIGIN ?? 'http://127.0.0.1:8080';

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // index.html only: admin.html is its own build (vite.admin.config.ts), never shipped with the app.
  build: { outDir: 'dist/client', emptyOutDir: true, rollupOptions: { input: 'index.html' } },
  // In development the API runs as its own process; `npm run dev` starts both.
  server: { proxy: { '/api': { target: API, changeOrigin: true } } },
  preview: { proxy: { '/api': { target: API, changeOrigin: true } } },
});
