import { describe, it, expect } from 'vitest';
import {
  openStoreToken,
  sealStoreToken,
  storeAccountBinding,
  storeTokenHash,
  unusedGrantMilliseconds,
} from './store-security.js';
const master = 'fixture-finance-encryption-key-at-least-32-characters';
describe('store receipt protection', () => {
  it('encrypts receipts with authenticated, randomized, domain-separated encryption', () => {
    const token = 'opaque_purchase_token',
      first = sealStoreToken(master, token),
      second = sealStoreToken(master, token);
    expect(first).not.toBe(second);
    expect(first).not.toContain(token);
    expect(openStoreToken(master, first)).toBe(token);
    expect(() => openStoreToken('wrong-master-key', first)).toThrow('STORE_TOKEN_UNAVAILABLE');
    const parts = first.split('.');
    parts[2] = 'A'.repeat(22);
    expect(() => openStoreToken(master, parts.join('.'))).toThrow('STORE_TOKEN_UNAVAILABLE');
    expect(storeTokenHash(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(storeAccountBinding(master, 'user-A')).not.toBe(storeAccountBinding(master, 'user-B'));
    expect(storeAccountBinding(master, 'user-A')).not.toContain('user-A');
  });
  it('revokes unused grant duration without removing consumed time or future independent purchases', () => {
    const now = new Date('2026-12-12T00:00:00Z');
    expect(unusedGrantMilliseconds('2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z', now)).toBe(
      19 * 86400_000,
    );
    expect(unusedGrantMilliseconds('2027-01-01T00:00:00Z', '2027-01-31T00:00:00Z', now)).toBe(
      30 * 86400_000,
    );
    expect(unusedGrantMilliseconds('2026-10-01T00:00:00Z', '2026-10-31T00:00:00Z', now)).toBe(0);
  });
});
