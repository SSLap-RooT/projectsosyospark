import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const reviewPath = 'mobile/change-impact.json';
const sharedPrefixes = [
  'apps/web/src/',
  'apps/web/public/',
  'apps/api/src/',
  'apps/worker/src/',
  'packages/contracts/src/',
  'packages/config/src/',
  'packages/database/src/',
  'packages/database/drizzle/',
];
const nativeFiles = new Set([
  'mobile/App.tsx',
  'mobile/index.ts',
  'mobile/app.config.ts',
  'mobile/package.json',
  'mobile/pnpm-lock.yaml',
  'mobile/.npmrc',
]);
const isTest = (path) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path);
const isNative = (path) =>
  !isTest(path) &&
  (nativeFiles.has(path) ||
    ['mobile/src/', 'mobile/assets/', 'mobile/plugins/', 'mobile/modules/'].some((prefix) =>
      path.startsWith(prefix),
    ));
export const affectedPaths = (paths) =>
  [...new Set(paths)].filter(
    (path) =>
      !isTest(path) && (isNative(path) || sharedPrefixes.some((prefix) => path.startsWith(prefix))),
  );

// This is a mandatory impact declaration, not an automated visual-parity verdict.
export function validateImpact(paths, review) {
  const affected = affectedPaths(paths);
  if (!affected.length) return [];
  const errors = [];
  if (!paths.includes(reviewPath)) errors.push('Update mobile/change-impact.json in this change.');
  if (!review || review.schemaVersion !== 1) return [...errors, 'Invalid impact review schema.'];
  if (!['native-change', 'compatible-api-change', 'no-client-change'].includes(review.mobileImpact))
    errors.push('Declare mobileImpact.');
  if (!['server-only', 'store-update'].includes(review.distribution))
    errors.push('Declare distribution: server-only or store-update.');
  if (typeof review.reason !== 'string' || review.reason.trim().length < 20)
    errors.push('Explain the native impact and API compatibility in reason.');
  const reviewed = new Set(Array.isArray(review.reviewedPaths) ? review.reviewedPaths : []);
  for (const path of affected)
    if (!reviewed.has(path)) errors.push(`Missing reviewed path: ${JSON.stringify(path)}`);
  const nativeChanged = affected.some(isNative);
  if (nativeChanged && review.mobileImpact !== 'native-change')
    errors.push('Native runtime changes require mobileImpact=native-change.');
  if (review.mobileImpact === 'native-change' && !nativeChanged)
    errors.push('Declared native change has no native runtime files in the diff.');
  if (review.mobileImpact === 'native-change' && review.distribution !== 'store-update')
    errors.push('Native changes require a store update; OTA is not configured in this app.');
  return errors;
}

export function eventRange(eventName, event) {
  let base, head;
  if (eventName === 'pull_request') {
    base = event?.pull_request?.base?.sha;
    head = event?.pull_request?.head?.sha;
  } else if (eventName === 'push') {
    base = event?.before;
    head = event?.after;
  }
  const valid = (sha) => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha);
  if (!valid(base) || !valid(head) || /^0+$/.test(head))
    throw new Error('Missing Git event commit range. Run locally with --staged.');
  // A newly pushed branch has no previous tip. Its PR checks the full base/head range.
  return [/^0+$/.test(base) ? `${head}^` : base, head];
}

export function eventDiffArguments(eventName, event) {
  const [base, head] = eventRange(eventName, event);
  // PRs review their own changes, even when the target branch has advanced.
  return eventName === 'pull_request' ? [`${base}...${head}`] : [base, head];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const root = resolve(import.meta.dirname, '../..');
    const args = process.argv.slice(2);
    let diffArgs;
    if (args.length === 1 && args[0] === '--staged') diffArgs = ['--cached', 'HEAD'];
    else if (!args.length) {
      const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
      diffArgs = eventDiffArguments(process.env.GITHUB_EVENT_NAME, event);
    } else throw new Error('Use no arguments in CI or --staged locally.');
    const paths = execFileSync(
      'git',
      ['diff', '--no-renames', '--name-only', '-z', ...diffArgs, '--'],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    )
      .split('\0')
      .filter(Boolean);
    const review = affectedPaths(paths).length
      ? JSON.parse(readFileSync(resolve(root, reviewPath), 'utf8'))
      : null;
    const errors = validateImpact(paths, review);
    if (errors.length) {
      for (const error of errors) console.error(`MOBILE_IMPACT_BLOCKED: ${error}`);
      process.exitCode = 1;
    } else
      console.log(`MOBILE_IMPACT_PASSED (${affectedPaths(paths).length} runtime paths reviewed)`);
  } catch {
    console.error('MOBILE_IMPACT_BLOCKED: Unable to verify the change range or review document.');
    process.exitCode = 1;
  }
}
