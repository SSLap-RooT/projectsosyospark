// Pre-existing business tests model an already verified administrator. Keep
// ordinary login, account eligibility and regional authorization in the chain.
// The dedicated e-mail suite uses the actual step-up service and Redis.
import { beforeAll, afterAll, expect, vi } from 'vitest';
import { AdminEmailService } from './src/auth/admin-email.service.js';
let restore: (() => void) | undefined;
beforeAll(() => {
  if (expect.getState().testPath?.endsWith('admin-email.integration.test.ts')) return;
  const verified = vi.spyOn(AdminEmailService.prototype, 'verified').mockResolvedValue(true);
  restore = () => verified.mockRestore();
});
afterAll(() => restore?.());
