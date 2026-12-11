import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReleasePlan, productionChecks } from '../scripts/release-plan.mjs';

const base = {
  target: 'Candidate',
  version: '0.1.0',
  lastCode: 0,
  now: 1800000000000,
  sourceCommit: 'a'.repeat(40),
  readiness: { checks: {} },
};
test('versions increase beyond both time and the previous Play upload, including clock rollback', () => {
  const first = createReleasePlan(base);
  const next = createReleasePlan({ ...base, now: base.now - 60000, lastCode: first.versionCode });
  assert.ok(first.versionCode > 0);
  assert.equal(next.versionCode, first.versionCode + 1);
});
test('production blocks missing acceptance while a candidate reports every missing requirement', () => {
  const candidate = createReleasePlan(base);
  assert.deepEqual(candidate.unfinished, productionChecks);
  assert.equal(candidate.googlePlayApproved, false);
  assert.throws(
    () => createReleasePlan({ ...base, target: 'Production' }),
    /Production release blocked/,
  );
  const readiness = { checks: Object.fromEntries(productionChecks.map((key) => [key, true])) };
  assert.equal(
    createReleasePlan({ ...base, readiness, target: 'Production' }).unfinished.length,
    0,
  );
  assert.deepEqual(base.readiness.checks, {});
  assert.equal(createReleasePlan({ ...base, target: 'Auto' }).target, 'Candidate');
  assert.equal(createReleasePlan({ ...base, readiness, target: 'Auto' }).target, 'Production');
});
test('invalid versions, source identities and exhausted Play version codes are refused', () => {
  for (const update of [
    { version: '../file' },
    { lastCode: 2100000000 },
    { lastCode: -1 },
    { lastCode: 1.5 },
    { sourceCommit: 'main' },
    { target: 'SkipChecks' },
    { now: NaN },
  ])
    assert.throws(() => createReleasePlan({ ...base, ...update }));
});
