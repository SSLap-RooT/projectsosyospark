import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export function allowedPackagePath(name) {
  const localNativeSource =
    typeof name === 'string' &&
    /^mobile\/modules\/sosyospark-(billing|updates)\/android\/(?:build\.gradle|src\/main\/(?:AndroidManifest\.xml|java\/expo\/modules\/sosyospark\1\/[A-Za-z]+\.kt))$/.test(
      name,
    );
  return (
    typeof name === 'string' &&
    !/[\\:\x00-\x1f\x7f]/.test(name) &&
    !name
      .split('/')
      .some(
        (part) =>
          !part ||
          part === '.' ||
          part === '..' ||
          ['node_modules', 'ios', '.git', '.expo', 'artifacts'].includes(part) ||
          (part === 'android' && !localNativeSource),
      ) &&
    (name.startsWith('mobile/') ||
      name.startsWith('packages/contracts/') ||
      name === 'BUILD_MOBILE_README.txt') &&
    !/(?:^|\/)(?:\.env(?:\..*)?|google-services\.json)$/.test(name) &&
    !/\.(?:jks|keystore|pem|key)$/i.test(name) &&
    name !== 'mobile/server.mobile.env.example'
  );
}

export function verifySourcePackage(manifestFile) {
  const root = realpathSync(dirname(manifestFile));
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  if (
    manifest.schemaVersion !== 1 ||
    manifest.repository !== 'SSLap-RooT/projectsosyospark' ||
    !/^[a-f0-9]{40}$/.test(manifest.sourceCommit) ||
    manifest.sourceCI?.conclusion !== 'success' ||
    manifest.sourceCI?.headSha !== manifest.sourceCommit ||
    !manifest.files ||
    typeof manifest.files !== 'object'
  )
    throw new Error('Invalid source package identity');
  for (const required of [
    'mobile/App.tsx',
    'mobile/Publish-Mobile.ps1',
    'mobile/pnpm-lock.yaml',
    'mobile/modules/sosyospark-updates/android/build.gradle',
    'mobile/modules/sosyospark-updates/android/src/main/AndroidManifest.xml',
    'mobile/modules/sosyospark-updates/android/src/main/java/expo/modules/sosyosparkupdates/SosyoSparkUpdatesModule.kt',
    'mobile/modules/sosyospark-updates/expo-module.config.json',
    'packages/contracts/dist/index.js',
    'packages/contracts/dist/index.d.ts',
  ])
    if (!Object.hasOwn(manifest.files, required))
      throw new Error(`Missing package component: ${required}`);
  for (const [name, digest] of Object.entries(manifest.files)) {
    if (!allowedPackagePath(name) || !/^[a-f0-9]{64}$/.test(digest))
      throw new Error('Unsafe package entry');
    const target = resolve(root, name);
    if (!lstatSync(target).isFile() || !realpathSync(target).startsWith(root + sep))
      throw new Error('Package entry is not a local regular file');
    if (createHash('sha256').update(readFileSync(target)).digest('hex') !== digest)
      throw new Error(`Source file differs from the CI package: ${name}`);
  }
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const manifest = verifySourcePackage(resolve(process.argv[2]));
    console.log(`SOURCE_PACKAGE_VERIFIED: ${manifest.sourceCommit}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Source package verification failed');
    process.exitCode = 1;
  }
}
