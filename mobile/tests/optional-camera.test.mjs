import { test } from 'node:test';
import assert from 'node:assert/strict';
import camera from '../plugins/optional-camera.cjs';

test('camera hardware remains optional while the camera permission removal directive is preserved', () => {
  const permission = { $: { 'android:name': 'android.permission.CAMERA', 'tools:node': 'remove' } };
  const other = {
    $: { 'android:name': 'android.hardware.location.gps', 'android:required': 'true' },
  };
  const manifest = { manifest: { 'uses-permission': [permission], 'uses-feature': [other] } };
  camera.optionalCamera(manifest);
  camera.optionalCamera(manifest);
  assert.deepEqual(manifest.manifest['uses-permission'], [permission]);
  assert.deepEqual(manifest.manifest['uses-feature'], [
    other,
    { $: { 'android:name': 'android.hardware.camera', 'android:required': 'false' } },
    { $: { 'android:name': 'android.hardware.camera.autofocus', 'android:required': 'false' } },
  ]);
});
test('existing required and duplicate camera features cannot keep filtering camera-less devices', () => {
  const manifest = {
    manifest: {
      'uses-feature': [
        { $: { 'android:name': 'android.hardware.camera', 'android:required': 'true' } },
        { $: { 'android:name': 'android.hardware.camera', 'android:required': 'true' } },
      ],
    },
  };
  camera.optionalCamera(manifest);
  assert.equal(manifest.manifest['uses-feature'].length, 2);
  assert.ok(
    manifest.manifest['uses-feature'].every((feature) => feature.$['android:required'] === 'false'),
  );
  assert.throws(() => camera.optionalCamera({}), /manifest root missing/);
});

test('native QR scanner enables the runtime camera permission and keeps hardware optional', () => {
  const manifest = {
    manifest: {
      'uses-permission': [
        { $: { 'android:name': 'android.permission.CAMERA', 'tools:node': 'remove' } },
        { $: { 'android:name': 'android.permission.CAMERA' } },
      ],
    },
  };
  camera.optionalCamera(manifest, { cameraEnabled: true });
  camera.optionalCamera(manifest, { cameraEnabled: true });
  assert.deepEqual(manifest.manifest['uses-permission'], [
    { $: { 'android:name': 'android.permission.CAMERA' } },
  ]);
  assert.ok(
    manifest.manifest['uses-feature'].every((feature) => feature.$['android:required'] === 'false'),
  );
});
