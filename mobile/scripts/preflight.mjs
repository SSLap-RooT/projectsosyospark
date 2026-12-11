import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { readFirebaseConfig } from './firebase-config.mjs';

const root = resolve(import.meta.dirname, '..');
const problems = [];
const disk = statfsSync(root);
if (disk.bavail * disk.bsize < 10 * 1024 ** 3)
  problems.push('At least 10 GiB free disk space is required before provisioning/building Android');
for (const tool of ['java', 'keytool']) {
  const result = spawnSync(tool, [tool === 'keytool' ? '-help' : '-version'], { stdio: 'ignore' });
  if (result.error || result.status !== 0) problems.push(`${tool} is not available`);
}
if (!existsSync(resolve(root, 'node_modules/expo/package.json')))
  problems.push('Install the separate mobile dependencies using pnpm');
const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
if (
  !sdk ||
  !['android-37.0', 'android-37'].some((platform) =>
    existsSync(resolve(sdk, `platforms/${platform}/android.jar`)),
  )
)
  problems.push('Android SDK platform 37 is required');
const firebasePath = resolve(
  process.env.SOSYO_GOOGLE_SERVICES_FILE ?? resolve(root, 'google-services.json'),
);
if (!existsSync(firebasePath)) problems.push('Provide google-services.json for com.sosyospark.app');
else {
  try {
    readFirebaseConfig(firebasePath);
  } catch {
    problems.push('Invalid Firebase configuration JSON');
  }
}
if (process.argv.includes('--release')) {
  for (const key of [
    'SOSYO_UPLOAD_STORE_FILE',
    'SOSYO_UPLOAD_STORE_PASSWORD',
    'SOSYO_UPLOAD_KEY_ALIAS',
    'SOSYO_UPLOAD_KEY_PASSWORD',
  ])
    if (!process.env[key]) problems.push(`Set ${key}; values are never printed`);
  if (process.env.SOSYO_UPLOAD_STORE_FILE && !existsSync(process.env.SOSYO_UPLOAD_STORE_FILE))
    problems.push('Upload keystore file not found');
  if (!existsSync(resolve(root, 'pnpm-lock.yaml')))
    problems.push('A verified mobile pnpm-lock.yaml is required');
  const readiness = JSON.parse(readFileSync(resolve(root, 'release-readiness.json'), 'utf8'));
  const requiredBeforeBuild = [
    'publishedWebMobileAppearanceMatched',
    'liveMobileLoginAndSessionVerified',
    'allRequestedUserFeaturesImplemented',
    'accountDeletionAndExternalResource',
    'digitalPurchasesPolicy',
    'privacyDataSafetyAndChildSafety',
  ];
  for (const key of requiredBeforeBuild)
    if (readiness.checks[key] !== true) problems.push(`Unfinished release requirement: ${key}`);
}
for (const message of problems) process.stderr.write(`BLOCKED: ${message}\n`);
process.exitCode = problems.length ? 1 : 0;
if (!problems.length)
  process.stdout.write('Technical prerequisites present. This is not Google Play approval.\n');
