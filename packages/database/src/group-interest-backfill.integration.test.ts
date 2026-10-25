import { readFile } from 'node:fs/promises';
import { afterAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient } from './client.js';

const client = createDatabaseClient({
  connectionString: buildDatabaseUrl(loadDatabaseEnv(process.env)),
  max: 1,
});
afterAll(async () => client.close());

describe('group interest migration backfill', () => {
  it('moves exact single matches and leaves ambiguous or unknown legacy categories for review', async () => {
    const migration = await readFile(
      new URL('../drizzle/0082_group_interest_profiles.sql', import.meta.url),
      'utf8',
    );
    await client.sql.begin(async (sql) => {
      await sql`create temporary table interest_categories(id uuid primary key default gen_random_uuid(), active boolean default true) on commit drop`;
      await sql`create temporary table interests(id uuid primary key default gen_random_uuid(), category_id uuid, slug text, name text, active boolean default true) on commit drop`;
      await sql`create temporary table group_categories(id uuid primary key default gen_random_uuid(), slug text, name_key text) on commit drop`;
      await sql`create temporary table groups(id uuid primary key default gen_random_uuid(), category_id uuid, interest_category_id uuid, interest_review_required boolean default true) on commit drop`;
      await sql`create temporary table group_interest_links(group_id uuid, interest_id uuid) on commit drop`;
      const [category] = await sql<
        { id: string }[]
      >`insert into interest_categories default values returning id`;
      await sql`insert into interests(category_id, slug, name) values (${category!.id}, 'walking', 'Doğa yürüyüşü'), (${category!.id}, 'music', 'Ortak ad'), (${category!.id}, 'painting', 'Ortak ad')`;
      await sql`insert into group_categories(slug, name_key) values ('walking', 'Legacy walking'), ('old-art', 'Ortak ad'), ('unknown', 'Bilinmeyen')`;
      await sql`insert into groups(category_id) select id from group_categories`;
      await sql.unsafe(migration.split('--> statement-breakpoint')[1]!);
      const rows = await sql<{ slug: string; interest_review_required: boolean; linked: number }[]>`
        select gc.slug, g.interest_review_required, (select count(*)::int from group_interest_links gil where gil.group_id = g.id) as linked
        from groups g join group_categories gc on gc.id = g.category_id order by gc.slug
      `;
      expect(rows).toEqual([
        { slug: 'old-art', interest_review_required: true, linked: 0 },
        { slug: 'unknown', interest_review_required: true, linked: 0 },
        { slug: 'walking', interest_review_required: false, linked: 1 },
      ]);
    });
  });
});
