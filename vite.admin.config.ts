import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The owner's admin as a build of its own: none of it ships with the app, so on app.* there is
// not even a file to find. server/main.ts serves dist/admin on admin.* to the owner alone.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  publicDir: false,
  build: {
    outDir: 'dist/admin',
    emptyOutDir: true,
    rollupOptions: { input: 'admin.html' },
  },
});
