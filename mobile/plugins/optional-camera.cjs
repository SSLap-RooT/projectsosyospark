function optionalCamera(manifest) {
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
  return manifest;
}
module.exports = { optionalCamera };
