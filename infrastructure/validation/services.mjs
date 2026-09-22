// Only called inside the isolated release-ready namespace; never accepts host URLs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

assert.equal(process.cwd(), '/workspace');
assert.equal(existsSync('/run'), false);
assert.equal(existsSync('/opt/sosyospark'), false);
assert.equal(process.env.CI_DISPOSABLE_SERVICES, 'true');
assert.equal(process.env.DATABASE_URL, undefined);
assert.equal(readFileSync('/proc/net/route', 'utf8').trim().split('\n').length, 1);
const require = createRequire('/workspace/packages/database/package.json');
const postgres = require('postgres');
const sql = postgres({
  host: '127.0.0.1',
  port: 55486,
  username: 'sosyospark',
  database: 'sosyospark',
  max: 1,
  onnotice: () => {},
});
try {
  const mode = process.argv[2];
  if (mode === 'before') {
    const [row] = await sql`select to_regclass('public.users') as users,
      to_regclass('drizzle.__drizzle_migrations') as ledger`;
    assert.deepEqual(row, { users: null, ledger: null });
    await sql.unsafe('create database passport_test');
    await sql.unsafe('create database support_task_test');
  } else if (mode === 'ledger' || mode === 'unchanged') {
    const folder = '/workspace/packages/database/drizzle/';
    const journal = JSON.parse(readFileSync(folder + 'meta/_journal.json', 'utf8'));
    const expected = journal.entries.map((entry) => ({
      hash: createHash('sha256')
        .update(readFileSync(folder + entry.tag + '.sql'))
        .digest('hex'),
      created_at: String(entry.when),
    }));
    const rows =
      await sql`select id, hash, created_at::text from drizzle.__drizzle_migrations order by id`;
    assert.deepEqual(
      rows.map(({ hash, created_at }) => ({ hash, created_at })),
      expected,
    );
    const serialized = JSON.stringify(rows);
    if (mode === 'ledger') writeFileSync('/tmp/initial-ledger.json', serialized);
    else assert.equal(serialized, readFileSync('/tmp/initial-ledger.json', 'utf8'));
    if (mode === 'unchanged') {
      // Clone only after migration and no-op verification, before any test writes.
      // This connection is the existing isolated PostgreSQL service, not production.
      await sql.unsafe('create database participation_test template sosyospark');
    }
  } else if (mode === 'bucket') {
    const aws = createRequire('/workspace/packages/test-utils/package.json')('@aws-sdk/client-s3');
    const client = new aws.S3Client({
      region: 'us-east-1',
      endpoint: 'http://127.0.0.1:9000',
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.MINIO_ACCESS_KEY,
        secretAccessKey: process.env.MINIO_SECRET_KEY,
      },
    });
    try {
      await client.send(new aws.CreateBucketCommand({ Bucket: 'sosyospark' }));
      await assert.rejects(
        client.send(new aws.GetBucketPolicyCommand({ Bucket: 'sosyospark' })),
        (error) => error.name === 'NoSuchBucketPolicy',
      );
    } finally {
      client.destroy();
    }
  } else throw new Error('Unknown fixture operation');
} finally {
  await sql.end({ timeout: 5 });
}
