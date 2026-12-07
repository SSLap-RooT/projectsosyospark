import { describe, expect, it } from 'vitest';
import { editorialStory, matchesEditorialStory } from './editorial-story.js';

const first = {
  url: 'https://source-a.example/haber/kar',
  name: 'A',
  title: 'Amasya genelinde kar yağışı nedeniyle 30 köy yolu ulaşıma kapandı',
  content:
    'Yoğun kar yağışı Amasya genelinde 30 köy yolunu kapattı. İl Özel İdaresi ekipleri kapanan yolları yeniden ulaşıma açmak için çalışmalarını sürdürüyor.',
};

const second = {
  url: 'https://source-b.example/amasya',
  name: 'B',
  title: "Amasya'da 30 Köyün Yolu Kardan Kapandı!",
  content:
    'Amasya’da kar yüzünden kapanan 30 köy yoluna İl Özel İdaresi ekipleri müdahale ediyor. Çalışmaların ardından yolların yeniden açılması bekleniyor.',
};

describe('editorial story identity', () => {
  it('matches the same Amasya incident in two different headlines and reports', () => {
    const a = editorialStory(first);
    const b = editorialStory(second);
    expect(a.bodyHash).not.toBe(b.bodyHash);
    expect(matchesEditorialStory(a.signature, b.signature)).toBe(true);
  });

  it('keeps a similar report with a different headline figure distinct', () => {
    const changed = { ...second, title: second.title.replace('30', '12') };
    expect(
      matchesEditorialStory(editorialStory(first).signature, editorialStory(changed).signature),
    ).toBe(false);
  });

  it('keeps unrelated reports about weather in the same province distinct', () => {
    const other = {
      ...second,
      title: 'Amasya’da kar nedeniyle okullar tatil edildi',
      content:
        'Amasya Valiliği yoğun kar yağışının ardından eğitime bir gün ara verildiğini duyurdu. Öğrenciler için okulların yeni takvimi yarın açıklanacak.',
    };
    expect(
      matchesEditorialStory(editorialStory(first).signature, editorialStory(other).signature),
    ).toBe(false);
  });

  it('gives a copied story the same fingerprint despite duplicate paragraphs and casing', () => {
    const copy = {
      ...second,
      content: `${first.content}\n\n${first.content.toLocaleUpperCase('tr-TR')}`,
    };
    expect(editorialStory(copy).bodyHash).toBe(editorialStory(first).bodyHash);
  });
});
