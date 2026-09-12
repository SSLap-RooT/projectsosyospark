import { describe, expect, it } from 'vitest';
import { inspectShowcaseContent } from './showcase-content-policy.js';

describe('ShowcaseContentPolicy', () => {
  it('detects prohibited keywords with obfuscation and Turkish chars', () => {
    // Exact match
    expect(inspectShowcaseContent('Ruhsatlı Tabanca', 'Temiz kullanılmış tabanca.')).toEqual({
      code: 'SHOWCASE_PROHIBITED_CONTENT',
      matchedTerm: 'tabanca',
    });

    // Turkish char variation
    expect(
      inspectShowcaseContent('Çalıntı Bisiklet', 'Uygun fiyata acil çalıntı bisiklet'),
    ).not.toBeNull();

    // Obfuscated
    expect(inspectShowcaseContent('Satılık s.i.l.a.h', 'Kutulu faturalı')).not.toBeNull();
    expect(inspectShowcaseContent('A++ replika çanta', 'Birebir orijinal gibi')).not.toBeNull();
    expect(inspectShowcaseContent('TC Kimlik datası', 'Tüm ilçe verileri')).not.toBeNull();
    expect(inspectShowcaseContent('Elektronik sigara likiti', 'Meyve aromalı')).not.toBeNull();
  });

  it('allows safe, legitimate showcase items without false positives', () => {
    // Normal handmade bag
    expect(
      inspectShowcaseContent(
        'El Yapımı Örgü Çanta',
        'Doğal pamuk ipliğinden elde örülmüş şık omuz çantası. Sıfır ayarında.',
      ),
    ).toBeNull();

    // Normal electronics
    expect(
      inspectShowcaseContent(
        'Sony Kablosuz Kulaklık',
        'Az kullanılmış, kutusu ve garantisi mevcut bluetooth kulaklık.',
      ),
    ).toBeNull();

    // Normal furniture / decor
    expect(
      inspectShowcaseContent(
        'Ahşap Sehpa Takımı',
        'Masif çam ağacından üretilmiş 3lü zigon sehpa takımı.',
      ),
    ).toBeNull();
  });
});
