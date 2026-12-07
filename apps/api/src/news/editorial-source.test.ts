import { describe, expect, it } from 'vitest';
import { approvedSource, parseEditorialSource, publicSourceIp } from './editorial-source.js';

const source = new URL('https://news.example.org/city');

describe('editorial sources', () => {
  it('accepts only configured HTTPS hosts and strips document fragments', () => {
    const hosts = new Set([source.hostname]);
    expect(approvedSource(source.href + '#photo', hosts).href).toBe(source.href);
    expect(() => approvedSource('https://other.example.org/city', hosts)).toThrow();
    expect(() => approvedSource('https://news.example.org:8080/city', hosts)).toThrow();
    expect(() => approvedSource('http://news.example.org/city', hosts)).toThrow();
    expect(() => approvedSource('https://person@news.example.org/city', hosts)).toThrow();
  });

  it('rejects a resolved host if any DNS answer points to a non-public network', () => {
    expect(publicSourceIp(['8.8.8.8'])).toBe('8.8.8.8');
    expect(() => publicSourceIp(['8.8.8.8', '127.0.0.1'])).toThrow();
    expect(() => publicSourceIp(['192.168.10.3'])).toThrow();
  });

  it('retains article paragraphs and lists while removing non-editorial areas', () => {
    const article = parseEditorialSource(
      `
      <meta property="og:site_name" content="Kent Belediyesi">
      <h1>Semt pazarının saati güncellendi</h1>
      <article>
        <p>Belediye, mahalle sakinlerine yaptığı açıklamada pazarın cumartesi günleri saat 09.00'da açılacağını bildirdi.</p>
        <aside><p>Reklam metni.</p></aside>
        <p>Pazarın yeri değişmedi. Ulaşım için normal otobüs güzergâhı kullanılabilir.</p>
        <ul><li><p>Birinci durak: Merkez.</p></li><li>İkinci durak: Çarşı.</li></ul>
        <p>Pazarın yeri değişmedi. Ulaşım için normal otobüs güzergâhı kullanılabilir.</p>
      </article>
    `,
      source,
    );
    expect(article.name).toBe('Kent Belediyesi');
    expect(article.title).toBe('Semt pazarının saati güncellendi');
    expect(article.content).toContain('Birinci durak: Merkez.\n\nİkinci durak: Çarşı.');
    expect(article.content.match(/Birinci durak/g)).toHaveLength(1);
    expect(article.content.match(/Pazarın yeri değişmedi/g)).toHaveLength(1);
    expect(article.content).not.toContain('Reklam metni');
  });

  it('finds the article’s structured, social and inline images in order', () => {
    const article = parseEditorialSource(
      `
      <script type="application/ld+json">{"@type":"NewsArticle","image":[{"contentUrl":"/media/article.jpg"}]}</script>
      <meta property="og:image" content="/media/article.jpg#same-image">
      <meta name="twitter:image" content="https://cdn.example.org/town.webp">
      <header><img src="/site-logo.png"></header>
      <h1>Semt pazarı açılıyor</h1>
      <article><p>Belediye, mahalle sakinlerine yaptığı açıklamada pazarın cumartesi günleri saat dokuzda açılacağını bildirdi.</p>
        <img data-src="photos/market.jpg" src="data:image/png;base64,placeholder">
        <img src="http://cdn.example.org/insecure.jpg">
      </article>
    `,
      new URL('/yerel/haber', source),
    );
    expect(article.imageUrls).toEqual([
      'https://news.example.org/media/article.jpg',
      'https://cdn.example.org/town.webp',
      'https://news.example.org/yerel/photos/market.jpg',
    ]);
  });
});
