import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Anonim paylaşım additive migration', () => {
  const directory = new URL('../drizzle/', import.meta.url);
  const migration = readFileSync(new URL('0057_passport_anonymous_share.sql', directory), 'utf8');
  it('varsayılan kapalı, unique ve tutarlı state; destructive/backfill yok', () => {
    expect(migration).toMatch(/passport_share_enabled boolean NOT NULL DEFAULT false/);
    expect(migration).toContain('CREATE UNIQUE INDEX user_profiles_passport_share_id_uidx');
    expect(migration).toContain('passport_share_state_chk');
    expect(migration).not.toMatch(/\b(drop|rename|delete|update|insert|truncate)\b/i);
    expect(migration).not.toContain('passport_visibility');
  });
  it('journal zinciri sıralı, benzersiz ve tüm dosyalar okunabilir', () => {
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', directory), 'utf8')) as {
      entries: { idx: number; when: number; tag: string }[];
    };
    expect(new Set(journal.entries.map((entry) => entry.tag)).size).toBe(journal.entries.length);
    journal.entries.forEach((entry, i) => {
      expect(entry.idx).toBe(i);
      if (i) expect(entry.when).toBeGreaterThan(journal.entries[i - 1]!.when);
      expect(readFileSync(new URL(`${entry.tag}.sql`, directory), 'utf8').trim()).not.toBe('');
    });
    // Yeni migration'lar eklense de anonim paylaşım tarihsel konumunda kalmalı.
    expect(journal.entries[56]).toMatchObject({
      idx: 56,
      tag: '0057_passport_anonymous_share',
    });
  });
});
