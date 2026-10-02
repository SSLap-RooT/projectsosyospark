import { describe, expect, it } from 'vitest';
import { getMessages, type Locale } from '../locale';
import { approvalsCopy } from './admin-approvals-copy';
import { badgeFormCopy, badgeRequirementCopy } from './admin-badges-copy';
import { copy } from './admin-copy';
import { moderationCopy } from './admin-moderation-copy';
import { text as auctionCopy } from '../auctions/auction-shared';
import { hostingModeText } from '../event-hosting/event-hosting-pages';
import { adminHostingCopy } from '../event-hosting/admin-hosting-copy';
import { interestCopy } from '../survey/admin-interests-copy';

/*
 * Yönetim ekranları üç dil ağacında da (tr/en/de) sunulur. Bir sözlüğe yalnız
 * bir dile anahtar eklemek, diğer dillerde ham kod ya da boş metin olarak
 * görünür — bu test o kaymayı kaynakta yakalar.
 */

const LOCALES: Locale[] = ['tr', 'en', 'de'];

/** İç içe sözlüklerin yaprak anahtar yollarını çıkarır ("a.b.c"). */
function keyPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

function expectSameKeys(dictionaries: Record<string, unknown>, name: string) {
  const reference = keyPaths(dictionaries.tr).sort();
  for (const locale of LOCALES) {
    expect(dictionaries[locale], `${name} (${locale})`).toBeDefined();
    expect(keyPaths(dictionaries[locale]).sort(), `${name} (${locale})`).toEqual(reference);
  }
}

describe('admin dictionary locale parity', () => {
  it.each([
    ['admin copy', copy],
    ['approvals copy', approvalsCopy],
    ['moderation copy', moderationCopy],
    ['hosting copy', adminHostingCopy],
    ['interests copy', interestCopy],
    ['badge form copy', badgeFormCopy],
    ['badge requirement copy', badgeRequirementCopy],
    ['auction copy', auctionCopy],
    // İşlev üç dili kendi içinde seçer; yaprak anahtarları eşit olmalı.
    [
      'hosting mode text',
      { tr: hostingModeText('tr'), en: hostingModeText('en'), de: hostingModeText('de') },
    ],
  ])('keeps %s aligned across tr, en and de', (_name, dictionary) => {
    expectSameKeys(dictionary as unknown as Record<string, unknown>, String(_name));
  });

  it('labels every state code in all three languages', () => {
    const reference = Object.keys(getMessages('tr').states).sort();
    expect(reference.length).toBeGreaterThan(0);
    for (const locale of LOCALES) {
      expect(Object.keys(getMessages(locale).states).sort(), locale).toEqual(reference);
    }
  });
});
