import { defineConfig } from 'vitest/config';

// Pure-logic tests (shared/): no server, no database, no DOM.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
