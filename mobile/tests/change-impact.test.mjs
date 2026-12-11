import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  affectedPaths,
  eventRange,
  eventDiffArguments,
  validateImpact,
} from '../scripts/check-change-impact.mjs';

const web = 'apps/web/src/features/feed/post-card.tsx';
const native = 'mobile/App.tsx';
const reviewPath = 'mobile/change-impact.json';
const review = {
  schemaVersion: 1,
  mobileImpact: 'native-change',
  distribution: 'store-update',
  reason: 'Update both feed renderers; preserve existing API response compatibility.',
  reviewedPaths: [web, native],
};

test('a web change cannot silently reuse an old review or omit a changed surface', () => {
  assert.ok(validateImpact([web], review).some((e) => e.includes('Update mobile/change-impact')));
  assert.ok(
    validateImpact([web, native, reviewPath], { ...review, reviewedPaths: [native] }).some((e) =>
      e.includes(web),
    ),
  );
  assert.deepEqual(validateImpact([web, native, reviewPath], review), []);
});

test('native distribution cannot be declared server-only and unaffected work needs no declaration', () => {
  assert.ok(
    validateImpact([web, native, reviewPath], { ...review, distribution: 'server-only' }).some(
      (e) => e.includes('store update'),
    ),
  );
  assert.deepEqual(validateImpact(['docs/example.md', 'apps/api/src/auth/auth.test.ts'], null), []);
  assert.deepEqual(affectedPaths([web, web, native]), [web, native]);
});

test('compatible API changes require an explicit reason and reviewed paths without a native edit', () => {
  const path = 'apps/api/src/events/events.service.ts';
  const declaration = {
    ...review,
    mobileImpact: 'compatible-api-change',
    distribution: 'server-only',
    reviewedPaths: [path],
  };
  assert.deepEqual(validateImpact([path, reviewPath], declaration), []);
  assert.ok(validateImpact([path, reviewPath], { ...declaration, reason: '' }).length);
});

test('commit ranges use event SHAs and reject untrusted git argument text', () => {
  const base = 'a'.repeat(40),
    head = 'b'.repeat(40);
  assert.deepEqual(
    eventRange('pull_request', { pull_request: { base: { sha: base }, head: { sha: head } } }),
    [base, head],
  );
  assert.deepEqual(eventRange('push', { before: base, after: head }), [base, head]);
  assert.deepEqual(
    eventDiffArguments('pull_request', {
      pull_request: { base: { sha: base }, head: { sha: head } },
    }),
    [`${base}...${head}`],
  );
  assert.deepEqual(eventDiffArguments('push', { before: base, after: head }), [base, head]);
  assert.throws(() => eventRange('push', { before: '--output=/private/file', after: head }));
});
