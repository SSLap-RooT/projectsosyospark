const { withAppBuildGradle } = require('expo/config-plugins');
const { addUploadSigning } = require('./upload-signing.cjs');

module.exports = function withUploadSigning(config) {
  return withAppBuildGradle(config, (result) => {
    if (result.modResults.language !== 'groovy')
      throw new Error('Unsupported Android Gradle language');
    result.modResults.contents = addUploadSigning(result.modResults.contents);
    return result;
  });
};
