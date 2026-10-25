import { readFile } from 'node:fs/promises';
import { afterAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient } from './client.js';

const client = createDatabaseClient({
  connectionString: buildDatabaseUrl(loadDatabaseEnv(process.env)),
  max: 1,
});
afterAll(async () => client.close());

describe('single group interest migration', () => {
  it('preserves existing links, flags multiple or self-selected News entries and never assumes an administrator assigned them', async () => {
    const migration = await readFile(
      new URL('../drizzle/0086_group_single_interest_admin_news.sql', import.meta.url),
      'utf8',
    );
    await client.sql.begin(async (sql) => {
      await sql`create temporary table interests(id uuid default gen_random_uuid(), slug text, name text) on commit drop`;
      await sql`create temporary table groups(id uuid default gen_random_uuid(), name text, interest_review_required boolean default false) on commit drop`;
      await sql`create temporary table group_interest_links(group_id uuid, interest_id uuid) on commit drop`;
      await sql`insert into interests(slug, name) values ('walking', 'Yürüyüş'), ('camping', 'Kamp'), ('news', 'Haberler')`;
      await sql`insert into groups(name) values ('single'), ('multiple'), ('legacy-news')`;
      await sql`insert into group_interest_links(group_id, interest_id)
        select g.id, i.id from groups g cross join interests i
        where (g.name = 'single' and i.slug = 'walking') or (g.name = 'multiple' and i.slug <> 'news') or (g.name = 'legacy-news' and i.slug = 'news')`;
      await sql.unsafe(migration.split('--> statement-breakpoint')[0]!);
      const rows = await sql<
        { name: string; interest_review_required: boolean; count: number; assigned: boolean }[]
      >`
        select g.name, g.interest_review_required, count(gil.interest_id)::int as count, bool_or(gil.admin_assigned) as assigned
        from groups g join group_interest_links gil on gil.group_id = g.id group by g.id, g.name, g.interest_review_required order by g.name
      `;
      expect(rows).toEqual([
        { name: 'legacy-news', interest_review_required: true, count: 1, assigned: false },
        { name: 'multiple', interest_review_required: true, count: 2, assigned: false },
        { name: 'single', interest_review_required: false, count: 1, assigned: false },
      ]);
    });
  });
});
