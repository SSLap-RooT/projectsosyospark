import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@sosyospark/contracts': fileURLToPath(
        new URL('../../packages/contracts/src/index.ts', import.meta.url),
      ),
      '@sosyospark/database': fileURLToPath(
        new URL('../../packages/database/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['src/passport/*.test.ts'],
    // Denetim BULGU-05: bu yapılandırma `*.integration.test.ts` dosyalarını da
    // topluyor; setup olmadan entegrasyon testleri canlı veritabanına yazabilir.
    setupFiles: ['./src/integration-test.setup.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 15000,
    hookTimeout: 60000,
  },
});
