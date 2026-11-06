import { defineConfig } from 'vitest/config';

// Denetim BULGU-05: bu paket yalnızca MinIO/Redis testleri içerir ve PostgreSQL'e
// yazmaz; yine de diğer entegrasyon yapılandırmalarıyla tutarlılık için koruma
// burada da etkinleştirildi. Guard, üretim veritabanı adını görürse hiç başlamaz.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.integration.test.ts'],
    setupFiles: ['./src/integration-test.setup.ts'],
    testTimeout: 30_000,
  },
});
