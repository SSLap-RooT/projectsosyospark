import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function config(extra) {
  return spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--input-type=module',
      '-e',
      `const {default:c}=await import(${JSON.stringify(new URL('../app.config.ts', import.meta.url).href)}); console.log(JSON.stringify({version:c.version,code:c.android.versionCode,keyboard:c.android.softwareKeyboardLayoutMode}));`,
    ],
    {
      env: {
        ...process.env,
        SOSYO_APP_VERSION: '0.1.0',
        SOSYO_ANDROID_VERSION_CODE: '1',
        ...extra,
      },
      encoding: 'utf8',
    },
  );
}
test('Expo consumes the planned version and preserves Android keyboard resizing', () => {
  const result = config({ SOSYO_APP_VERSION: '1.2.3', SOSYO_ANDROID_VERSION_CODE: '123456' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    version: '1.2.3',
    code: 123456,
    keyboard: 'resize',
  });
});
test('Expo rejects exhausted or invalid release versions instead of silently reusing version code one', () => {
  for (const extra of [
    { SOSYO_ANDROID_VERSION_CODE: '2100000001' },
    { SOSYO_ANDROID_VERSION_CODE: '0' },
    { SOSYO_ANDROID_VERSION_CODE: 'NaN' },
    { SOSYO_APP_VERSION: '../file' },
  ])
    assert.notEqual(config(extra).status, 0);
});
