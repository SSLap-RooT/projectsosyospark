import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('event category curation migration', () => {
  const migration = readFileSync(
    new URL('../drizzle/0063_curate_event_categories.sql', import.meta.url),
    'utf8',
  );
  it('retains the thirteen requested categories, not UI filters', () => {
    const retained = migration
      .split('INSERT INTO retained_event_categories VALUES')[1]!
      .split(';')[0]!;
    expect([...retained.matchAll(/\('[a-z-]+'/g)]).toHaveLength(13);
    expect(retained).toContain("'sosyal-bulusma'");
    expect(retained).toContain("'volunteering'");
    expect(retained).not.toMatch(/Katıldıklarım|Ücretsiz|Ücretli/);
  });
  it('reassigns event and interest references before removing categories, without deleting history', () => {
    expect(migration.indexOf('UPDATE events SET category_id')).toBeLessThan(
      migration.indexOf('DELETE FROM event_categories'),
    );
    expect(migration).toContain('INSERT INTO recommendation_interest_links');
    expect(migration).not.toMatch(
      /(?:DELETE FROM|TRUNCATE|DROP TABLE)\s+(?:events|event_participations|ledger|payments)\b/i,
    );
  });
});
