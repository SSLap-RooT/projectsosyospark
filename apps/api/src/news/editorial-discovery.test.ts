import { describe, expect, it } from 'vitest';
import { discoveryLinks, editorialSourceHosts } from './editorial-discovery.js';
import { publicationTime } from './editorial-source.js';

const url = new URL('https://www.example.org/haberler');
const hosts = editorialSourceHosts(url);

describe('regional editorial discovery', () => {
  it('discovers a published item and an alternate feed on the configured site', () => {
    const result = discoveryLinks(
      `<html><head>
      <link rel="alternate" type="application/rss+xml" href="/feed.xml">
      <link rel="alternate" type="application/rss+xml" href="https://elsewhere.example/feed.xml">
      </head><body><article><a href="/haber/yeni?utm_source=homepage">Haber başlığı</a></article></body></html>`,
      url,
      hosts,
    );
    expect(result.maps.map((map) => map.href)).toEqual(['https://www.example.org/feed.xml']);
    expect(result.candidates.map(({ url }) => url.href)).toEqual([
      'https://www.example.org/haber/yeni',
    ]);
  });

  it('takes publication dates from Atom and news sitemaps and treats modifications as undated', () => {
    const time = '2026-12-06T11:00:00+03:00';
    const atom = discoveryLinks(
      `<feed>
      <entry><link href="/haber/yeni"/><published>${time}</published></entry>
      <entry><link href="/haber/guncellendi"/><updated>${time}</updated></entry>
    </feed>`,
      url,
      hosts,
    );
    const map = discoveryLinks(
      `<urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
      <url><loc>https://www.example.org/yeni</loc><news:news><news:publication_date>${time}</news:publication_date></news:news></url>
      <url><loc>https://www.example.org/eski</loc><lastmod>${time}</lastmod></url>
    </urlset>`,
      url,
      hosts,
    );
    expect(atom.candidates.map((entry) => entry.publishedAt)).toEqual([
      Date.parse(time),
      undefined,
    ]);
    expect(map.candidates.map((entry) => entry.publishedAt)).toEqual([Date.parse(time), undefined]);
    expect(publicationTime('2026-12-06')).toBeUndefined();
    expect(publicationTime('2026-12-06T11:00')).toBeUndefined();
  });

  it('follows XML indexes under a urlset without treating the files as articles', () => {
    const result = discoveryLinks(
      `<urlset><url><loc>/sitemap-2026-12.xml</loc></url>
      <url><loc>/haber/yeni.html</loc></url>
      <url><loc>https://elsewhere.example/other.xml</loc></url></urlset>`,
      url,
      hosts,
    );
    expect(result.maps.map(({ pathname }) => pathname)).toEqual(['/sitemap-2026-12.xml']);
    expect(result.candidates.map(({ url }) => url.pathname)).toEqual(['/haber/yeni.html']);
  });
});
