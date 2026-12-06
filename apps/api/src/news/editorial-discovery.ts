import { parse } from 'parse5';
import { SaxesParser } from 'saxes';
import {
  approvedSource,
  attr,
  elements,
  fetchEditorialDocument,
  publicationTime,
} from './editorial-source.js';

type Candidate = { url: URL; publishedAt?: number };
type XmlEntry = { type: string; link?: string; date?: string; updated?: string };

const omitted = new Set(['script', 'style', 'nav', 'footer', 'form', 'aside', 'template']);
const xmlTags = new Set(['item', 'entry', 'url', 'sitemap']);
const tracking = /^(utm_[a-z_]+|fbclid|gclid|mc_cid|mc_eid)$/i;

export function editorialSourceHosts(url: URL): ReadonlySet<string> {
  const host = url.hostname;
  const hosts = new Set([host]);
  if (host.startsWith('www.')) hosts.add(host.slice(4));
  else hosts.add(`www.${host}`);
  return hosts;
}

export function discoveredSourceUrl(value: string, parent: URL, hosts: ReadonlySet<string>) {
  try {
    const url = approvedSource(new URL(value, parent).href, hosts);
    for (const key of Array.from(url.searchParams.keys())) {
      if (tracking.test(key)) url.searchParams.delete(key);
    }
    return url.href.length <= 2048 ? url : undefined;
  } catch {
    return undefined;
  }
}

function xmlEntries(body: string) {
  const entries: XmlEntry[] = [];
  const stack: string[] = [];
  const values: string[] = [];
  let entry: XmlEntry | undefined;
  let invalid = false;
  const parser = new SaxesParser();
  parser.on('doctype', () => {
    invalid = true;
  });
  parser.on('error', () => {
    invalid = true;
  });
  parser.on('opentag', (tag) => {
    const name = tag.name.split(':').at(-1)!.toLowerCase();
    stack.push(name);
    values.push('');
    if (xmlTags.has(name) && !entry) entry = { type: name };
    if (entry?.type === 'entry' && name === 'link' && stack.at(-2) === 'entry') {
      const relation = tag.attributes.rel;
      if ((!relation || relation === 'alternate') && tag.attributes.href)
        entry.link = tag.attributes.href;
    }
  });
  const collect = (text: string) => {
    const index = values.length - 1;
    if (index >= 0 && entry) values[index] = (values[index] + text).slice(0, 2048);
  };
  parser.on('text', collect);
  parser.on('cdata', collect);
  parser.on('closetag', () => {
    const name = stack.pop();
    const text = values.pop()?.trim();
    if (!entry || !name) return;
    if (name === entry.type) {
      if (entry.link && entries.length < 200) entries.push(entry);
      entry = undefined;
    } else if (text && stack.at(-1) === entry.type && (name === 'link' || name === 'loc')) {
      entry.link ??= text;
    } else if (
      text &&
      ((entry.type === 'item' && name === 'pubdate' && stack.at(-1) === 'item') ||
        (entry.type === 'entry' && name === 'published' && stack.at(-1) === 'entry') ||
        (entry.type === 'url' && name === 'publication_date' && stack.at(-1) === 'news'))
    ) {
      entry.date = text;
    } else if (text && name === 'lastmod' && stack.at(-1) === entry.type) {
      entry.updated = text;
    }
  });
  try {
    parser.write(body).close();
  } catch {
    return [];
  }
  return invalid ? [] : entries;
}

export function discoveryLinks(body: string, base: URL, hosts: ReadonlySet<string>) {
  const maps: URL[] = [];
  const candidates: Candidate[] = [];
  if (/^\s*(?:<\?xml\b[^>]*>\s*)?<(?:rss|feed|urlset|sitemapindex)\b/i.test(body)) {
    const entries = xmlEntries(body).sort(
      (a, b) =>
        (publicationTime(b.date ?? b.updated) ?? 0) - (publicationTime(a.date ?? a.updated) ?? 0),
    );
    for (const entry of entries) {
      const url = discoveredSourceUrl(entry.link!, base, hosts);
      if (!url) continue;
      const isXmlDocument = /\.xml(?:\.gz)?$/i.test(url.pathname);
      if (entry.type === 'sitemap' || (entry.type === 'url' && isXmlDocument)) maps.push(url);
      else if (!isXmlDocument) {
        const publishedAt = publicationTime(entry.date);
        candidates.push({ url, ...(publishedAt === undefined ? {} : { publishedAt }) });
      }
    }
    return { maps, candidates, format: 'xml' as const };
  }

  const doc = parse(body);
  for (const tag of elements(doc, omitted)) {
    if (
      tag.tagName === 'link' &&
      attr(tag, 'rel').split(/\s+/).includes('alternate') &&
      /\b(?:rss|atom)\+xml\b/i.test(attr(tag, 'type'))
    ) {
      const url = discoveredSourceUrl(attr(tag, 'href'), base, hosts);
      if (url) maps.push(url);
    }
    if (tag.tagName === 'a') {
      const raw = attr(tag, 'href');
      if (!raw) continue;
      const url = discoveredSourceUrl(raw, base, hosts);
      if (!url || url.href === base.href) continue;
      const leaf = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
      const withinArticle =
        tag.parentNode && 'tagName' in tag.parentNode && tag.parentNode.tagName === 'article';
      if (/\b(?:rss|sitemap)\b|\/feed\/?$/i.test(url.pathname)) maps.push(url);
      else if (
        withinArticle ||
        leaf.length >= 20 ||
        /\/haber\/[^/]+|\/news\/[^/]+/i.test(url.pathname)
      )
        candidates.push({ url });
    }
  }
  return { maps, candidates, format: 'html' as const };
}

export async function discoverEditorialArticles(start: URL, hosts: ReadonlySet<string>) {
  const documents = new Set<string>();
  const found = new Map<string, Candidate>();
  const options: URL[] = [start];
  let read = 0;
  while (options.length && documents.size < 4) {
    const endpoint = options.shift()!;
    if (documents.has(endpoint.href)) continue;
    documents.add(endpoint.href);
    try {
      const { body, url } = await fetchEditorialDocument(endpoint, hosts, true);
      read++;
      const { maps, candidates, format } = discoveryLinks(body, url, hosts);
      for (const candidate of candidates) {
        const existing = found.get(candidate.url.href);
        if (
          !existing ||
          (candidate.publishedAt !== undefined &&
            (existing.publishedAt === undefined || candidate.publishedAt < existing.publishedAt))
        )
          found.set(candidate.url.href, candidate);
      }
      options.push(...maps.slice(0, 3));
      if (endpoint === start && format === 'html') {
        for (const path of ['/feed/', '/news-sitemap.xml', '/sitemap.xml'])
          options.push(new URL(path, url));
      }
    } catch {
      if (endpoint === start) throw new Error('EDITORIAL_AGENT_SOURCE_UNREADABLE');
    }
  }
  if (read === 0) throw new Error('EDITORIAL_AGENT_SOURCE_UNREADABLE');
  return [...found.values()];
}
