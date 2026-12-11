import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captchaTokenFromCallback } from '../src/auth-links.ts';

const state = 'e001b61f-190a-4621-b981-7962b3b04000';
test('captcha callback is bound to the app destination and pending request state', () => {
  assert.equal(
    captchaTokenFromCallback(`sosyospark://captcha?state=${state}&token=valid-token`, state),
    'valid-token',
  );
  for (const value of [
    `https://attacker.example/captcha?state=${state}&token=valid-token`,
    `sosyospark://captcha/other?state=${state}&token=valid-token`,
    'sosyospark://captcha?state=another-request&token=valid-token',
    `sosyospark://captcha?state=${state}&token=a&token=b`,
    `sosyospark://captcha?state=${state}&token=valid-token#fragment`,
    `sosyospark://captcha?state=${state}&token=with%20space`,
    `sosyospark://captcha?state=${state}&token=${'a'.repeat(4097)}`,
  ])
    assert.equal(captchaTokenFromCallback(value, state), null);
});
