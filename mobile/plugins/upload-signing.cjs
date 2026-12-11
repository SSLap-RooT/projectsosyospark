const marker = '// SosyoSpark upload signing';
// Keep comments between the build type and its signing statement intact.
const releaseDebug =
  /(release\s*\{(?:\s|\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*?)signingConfig\s+signingConfigs\.debug\b/;

function addUploadSigning(source) {
  if (source.includes(marker)) {
    if (releaseDebug.test(source) || !/signingConfig\s+signingConfigs\.release\b/.test(source))
      throw new Error('Release upload signing was changed; review the generated Gradle file');
    return source;
  }
  if (!/signingConfigs\s*\{/.test(source) || !releaseDebug.test(source))
    throw new Error('Review the Android signing template before building');
  const configured = source.replace(releaseDebug, '$1signingConfig signingConfigs.release');
  return configured.replace(
    /signingConfigs\s*\{/,
    `signingConfigs {
        ${marker}; release never uses the generated debug key.
        release {
            if (System.getenv('SOSYO_UPLOAD_STORE_FILE')) {
                storeFile file(System.getenv('SOSYO_UPLOAD_STORE_FILE'))
                storePassword System.getenv('SOSYO_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('SOSYO_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('SOSYO_UPLOAD_KEY_PASSWORD')
            }
        }
`,
  );
}

module.exports = { addUploadSigning };
