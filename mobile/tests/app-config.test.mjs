import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

function config(extra, icons = false) {
  return spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--input-type=module',
      '-e',
      `const {default:c}=await import(${JSON.stringify(new URL('../app.config.ts', import.meta.url).href)}); console.log(JSON.stringify(${icons} ? {icon:c.icon, adaptive:c.android.adaptiveIcon, notifications:c.plugins.find(p=>p[0]==="expo-notifications")[1]} : {version:c.version,code:c.android.versionCode,keyboard:c.android.softwareKeyboardLayoutMode}));`,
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

test('launcher, themed and small notification icons use separate brand assets', () => {
  const result = config({}, true);
  assert.equal(result.status, 0, result.stderr);
  const { icon, adaptive, notifications } = JSON.parse(result.stdout);
  assert.equal(notifications.largeIcon, icon);
  const files = [icon, adaptive.foregroundImage, adaptive.monochromeImage, notifications.icon];
  assert.equal(new Set(files).size, 4);
  for (const file of files) {
    const png = readFileSync(new URL('../' + file, import.meta.url));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), file === notifications.icon ? 96 : 512);
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
    if (file === notifications.icon || file === adaptive.monochromeImage) assert.equal(png[25], 6);
  }
});
