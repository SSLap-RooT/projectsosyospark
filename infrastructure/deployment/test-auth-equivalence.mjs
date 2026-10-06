// Execute the actual reviewed resolver against an in-memory Drizzle-shaped fake.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { eligible, verify } from './auth-eligibility.mjs';
import { assertReviewed } from './auth-runtime-guard.mjs';
const root = fs.realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const { SessionService } = await import(
  pathToFileURL(root + '/apps/api/dist/auth/session.service.js')
);
const { isSessionExpired } = await import(
  pathToFileURL(root + '/apps/api/dist/auth/lib/session-expiry.js')
);
const { hashSessionToken } = await import(
  pathToFileURL(root + '/apps/api/dist/auth/lib/session-token.js')
);
const now = new Date();
const OriginalDate = Date;
globalThis.Date = class extends OriginalDate {
  constructor(...args) {
    super(...(args.length ? args : [+now]));
  }
  static now() {
    return +now;
  }
};
const reviewed = JSON.parse(
  fs.readFileSync(new URL('./auth-runtime-review.json', import.meta.url)),
);
assertReviewed(root, reviewed);
assert.throws(() => assertReviewed(root, {}));
assert.throws(() => assertReviewed(root, null));
for (const path of Object.keys(reviewed)) {
  assert.throws(() => assertReviewed(root, { ...reviewed, [path]: '0'.repeat(64) }));
}
const valid = {
  sessionId: 'fixture',
  userId: 'fixture',
  expiresAt: new Date(+now + 600000),
  absoluteExpiresAt: new Date(+now + 900000),
  lastSeenAt: now,
  revokedAt: null,
  status: 'active',
  accountKind: 'member',
  emailVerifiedAt: now,
  profilePresent: true,
  superAdmin: true,
};
const cases = [
  valid,
  undefined,
  { ...valid, expiresAt: new Date(0) },
  { ...valid, absoluteExpiresAt: new Date(0) },
  { ...valid, revokedAt: now },
  { ...valid, status: 'inactive' },
  { ...valid, emailVerifiedAt: null },
  { ...valid, profilePresent: false },
  { ...valid, superAdmin: false },
  { ...valid, accountKind: 'business' },
  { ...valid, accountKind: 'institution' },
  { ...valid, accountKind: 'business', emailVerifiedAt: null },
  { ...valid, accountKind: 'institution', emailVerifiedAt: null },
  { ...valid, expiresAt: now },
  { ...valid, absoluteExpiresAt: now },
  { ...valid, expiresAt: new Date(+now + 1) },
  { ...valid, absoluteExpiresAt: new Date(+now + 1) },
];
let writes = 0;
for (const row of cases) {
  let query = 0;
  const db = {
    select() {
      const selected = query++;
      const builder = new Proxy(
        {},
        {
          get(_, key) {
            if (key === 'limit')
              return async () =>
                selected === 0
                  ? row
                    ? [row]
                    : []
                  : selected === 1
                    ? row?.profilePresent
                      ? [
                          {
                            ...row,
                            id: 'fixture',
                            profileCreatedAt: now,
                            username: 'fixture',
                            firstName: 'Fixture',
                            lastName: 'Fixture',
                            themePreference: 'system',
                          },
                        ]
                      : []
                    : row?.superAdmin
                      ? [{ role: 'super_admin' }]
                      : [];
            return () => builder;
          },
        },
      );
      return builder;
    },
    update() {
      writes++;
      throw new Error('Unexpected touch');
    },
  };
  const runtime = new SessionService({ db }, { SESSION_LAST_SEEN_THROTTLE_SECONDS: 3600 });
  runtime.loadPremiumEntitlements = async () => ({});
  runtime.loadManagedOrganization = async () => null;
  let actual = false;
  try {
    actual =
      (await runtime.resolveSessionUncached('fixture', {})).user.platformRole === 'super_admin';
  } catch {
    actual = false;
  }
  assert.equal(eligible(row, now, isSessionExpired), actual);
  const tx = async (strings) => {
    assert.match(strings.join(''), /^select /);
    assert.doesNotMatch(strings.join(''), /\b(insert|update|delete)\b/i);
    assert.match(strings.join(''), /r\.active = true/);
    assert.match(strings.join(''), /r\.revoked_at is null/);
    return row ? [row] : [];
  };
  assert.equal(await verify(tx, 'fixture', isSessionExpired, now), actual);
}
assert.equal(writes, 0);
for (const token of ['', 'unknown-token', 'malformed token']) {
  const hash = hashSessionToken(token, 'fixture-secret');
  assert.equal(await verify(async () => [], hash, isSessionExpired, now), false);
  const runtime = new SessionService(
    {
      db: {
        select() {
          const builder = new Proxy(
            {},
            {
              get(_, key) {
                return key === 'limit' ? async () => [] : () => builder;
              },
            },
          );
          return builder;
        },
      },
    },
    {},
  );
  await assert.rejects(runtime.resolveSessionUncached(hash, {}));
}
globalThis.Date = OriginalDate;
console.log(
  `Auth runtime/preflight equivalence: ${cases.length + 3} PASS; drift guards PASS; writes=0 (in-memory)`,
);
