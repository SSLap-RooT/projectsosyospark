import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endNativeSession } from '../src/session-actions.ts';

test('logout revokes the session even if native device cleanup is unavailable', async () => {
  let revoked = false,
    cleared = false;
  await endNativeSession({
    unregisterDevice: async () => {
      throw new Error('mobile route disabled');
    },
    revokeSession: async () => {
      revoked = true;
    },
    clearLocalSession: async () => {
      assert.equal(revoked, true);
      cleared = true;
    },
  });
  assert.equal(cleared, true);
});
test('failed server revocation preserves the locally stored session', async () => {
  let cleared = false;
  await assert.rejects(() =>
    endNativeSession({
      unregisterDevice: async () => {},
      revokeSession: async () => {
        throw new Error('network unavailable');
      },
      clearLocalSession: async () => {
        cleared = true;
      },
    }),
  );
  assert.equal(cleared, false);
});
