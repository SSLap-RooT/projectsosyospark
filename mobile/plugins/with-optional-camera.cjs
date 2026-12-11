const { withAndroidManifest } = require('expo/config-plugins');
const { optionalCamera } = require('./optional-camera.cjs');

module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    mod.modResults = optionalCamera(mod.modResults);
    return mod;
  });
