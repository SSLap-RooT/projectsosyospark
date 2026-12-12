function optionalCamera(manifest, { cameraEnabled = false } = {}) {
  if (!manifest?.manifest) throw new Error('Android manifest root missing');
  const features = manifest.manifest['uses-feature'] ?? [];
  for (const name of ['android.hardware.camera', 'android.hardware.camera.autofocus']) {
    const matching = features.filter((feature) => feature.$?.['android:name'] === name);
    const feature = matching[0] ?? { $: { 'android:name': name } };
    feature.$['android:required'] = 'false';
    if (!matching.length) features.push(feature);
    for (const duplicate of matching.slice(1)) features.splice(features.indexOf(duplicate), 1);
  }
  manifest.manifest['uses-feature'] = features;
  if (cameraEnabled) {
    const permissions = manifest.manifest['uses-permission'] ?? [];
    const matches = permissions.filter(
      (p) => p.$?.['android:name'] === 'android.permission.CAMERA',
    );
    const camera = matches[0] ?? { $: { 'android:name': 'android.permission.CAMERA' } };
    delete camera.$['tools:node'];
    if (!matches.length) permissions.push(camera);
    for (const duplicate of matches.slice(1)) permissions.splice(permissions.indexOf(duplicate), 1);
    manifest.manifest['uses-permission'] = permissions;
  }
  return manifest;
}
module.exports = { optionalCamera };
