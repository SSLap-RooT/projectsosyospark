import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.tsx', 'src/**/*.test.ts'],
    exclude: ['src/**/*.integration.test.ts'],
    setupFiles: ['./vitest.setup.ts'],
    /*
     * The form tests drive userEvent through long multi-field flows, which takes
     * seconds on its own and overruns the 5s default when turbo runs packages in
     * parallel. These are slow, not hanging.
     */
    testTimeout: 20_000,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
