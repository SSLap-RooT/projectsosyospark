import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const productionChecks = [
  'publishedWebMobileAppearanceMatched',
  'liveMobileLoginAndSessionVerified',
  'allRequestedUserFeaturesImplemented',
  'realDeviceSmokeAndAccessibility',
  'fcmForegroundBackgroundAndAccountSwitch',
  'accountDeletionAndExternalResource',
  'digitalPurchasesPolicy',
  'privacyDataSafetyAndChildSafety',
];

export function createReleasePlan({
  target,
  version,
  lastCode = 0,
  now = Date.now(),
  sourceCommit,
  readiness,
}) {
  if (!['Auto', 'Production', 'Candidate'].includes(target))
    throw new Error('Unknown release target');
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Version must look like 1.2.3');
  if (!Number.isInteger(lastCode) || lastCode < 0 || lastCode >= 2100000000)
    throw new Error('Invalid previous Play version code');
  if (!/^[a-f0-9]{40}$/.test(sourceCommit)) throw new Error('Source commit identity missing');
  if (!Number.isFinite(now) || now < 0) throw new Error('Invalid build date');
  const versionCode = Math.max(lastCode + 1, Math.floor(now / 60000), 1);
  if (versionCode > 2100000000) throw new Error('Android version code limit exceeded');
  const unfinished = productionChecks.filter((key) => readiness?.checks?.[key] !== true);
  if (target === 'Auto') target = unfinished.length ? 'Candidate' : 'Production';
  if (target === 'Production' && unfinished.length)
    throw new Error(`Production release blocked: ${unfinished.join(', ')}`);
  return {
    schemaVersion: 1,
    target,
    version,
    versionCode,
    sourceCommit,
    unfinished,
    googlePlayApproved: false,
    artifactName: `sosyospark-${version}-${versionCode}-${target.toLowerCase()}.aab`,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [request, output] = process.argv.slice(2);
    const plan = createReleasePlan(JSON.parse(readFileSync(request, 'utf8')));
    writeFileSync(output, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' });
    console.log(`BUILD_PLAN_READY: ${plan.target} ${plan.version} (${plan.versionCode})`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Release planning failed');
    process.exitCode = 1;
  }
}
