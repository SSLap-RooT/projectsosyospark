import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import postgres from 'postgres';

const env = loadDatabaseEnv();
const url = buildDatabaseUrl(env);
const sql = postgres(url, { max: 1, prepare: false });

try {
  const tables = await sql`
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_type = 'BASE TABLE'
    order by table_name
  `;

  const migrations = await sql`
    select id, hash, created_at
    from drizzle.__drizzle_migrations
    order by created_at
  `.catch(() => []);

  console.log('Tables:');
  for (const row of tables) {
    console.log(`- ${row.table_name}`);
  }
  console.log('');
  console.log('Applied migrations:');
  if (migrations.length === 0) {
    console.log('(none)');
  } else {
    for (const row of migrations) {
      console.log(`- ${row.id} ${row.hash}`);
    }
  }
} finally {
  await sql.end({ timeout: 5 });
}
