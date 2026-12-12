const { withAndroidManifest } = require('expo/config-plugins');
const { optionalCamera } = require('./optional-camera.cjs');

module.exports = (config, options = {}) =>
  withAndroidManifest(config, (mod) => {
    mod.modResults = optionalCamera(mod.modResults, options);
    return mod;
  });
