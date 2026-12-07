import { HttpException } from '@nestjs/common';
import { Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIPv4 } from 'node:net';
import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5';

const blocked = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(network, bits, 'ipv4');
}

const maxPageBytes = 1_500_000;

export type EditorialSource = {
  url: string;
  name: string;
  title: string;
  content: string;
  publishedAt?: string;
  imageUrls?: string[];
};

export function publicationTime(value: string | undefined) {
  if (!value) return undefined;
  const date = value.trim();
  const iso = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i;
  const rss =
    /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), )?\d{1,2} [A-Za-z]{3} \d{4} \d\d:\d\d(?::\d\d)? (?:[+-]\d{4}|GMT|UTC|UT)$/;
  if (!iso.test(date) && !rss.test(date)) return undefined;
  const time = Date.parse(date);
  return Number.isFinite(time) ? time : undefined;
}

function sourceError(code: string, status = 422) {
  return new HttpException({ code }, status);
}

export function sourceHosts(value: string) {
  return new Set(
    value
      .split(',')
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function approvedSource(value: string, hosts: ReadonlySet<string>): URL {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !url.hostname.includes('.') ||
    isIPv4(url.hostname) ||
    !hosts.has(url.hostname)
  ) {
    throw sourceError('EDITORIAL_SOURCE_HOST_NOT_ALLOWED');
  }
  url.hash = '';
  return url;
}

export function publicSourceIp(addresses: string[]): string {
  const address = addresses[0];
  if (!address || addresses.some((ip) => !isIPv4(ip) || blocked.check(ip, 'ipv4'))) {
    throw sourceError('EDITORIAL_SOURCE_ADDRESS_NOT_ALLOWED');
  }
  return address;
}

async function getPage(url: URL, signal: AbortSignal, discovery: boolean) {
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  const address = publicSourceIp(await resolver.resolve4(url.hostname));
  // Pin the reviewed DNS answer to the TLS request. TLS still validates the
  // source hostname and no credentials or cookies are sent to the source.
  return new Promise<{ body: string; redirect?: string }>((resolve, reject) => {
    const req = request(
      {
        host: address,
        port: 443,
        servername: url.hostname,
        path: url.pathname + url.search,
        agent: false,
        signal,
        headers: {
          Host: url.hostname,
          Accept: discovery
            ? 'text/html, application/xhtml+xml, application/rss+xml, application/atom+xml, application/xml, text/xml'
            : 'text/html, application/xhtml+xml',
          'User-Agent': 'SosyoSparkEditorial/1.0',
        },
      },
      (response) => {
        const { location, 'content-type': type, 'content-length': length } = response.headers;
        const status = response.statusCode ?? 0;
        response.on('error', reject);
        if ([301, 302, 303, 307, 308].includes(status) && location) {
          response.destroy();
          resolve({ body: '', redirect: location });
          return;
        }
        const mediaType = type?.split(';')[0]?.trim().toLowerCase();
        const html = mediaType === 'text/html' || mediaType === 'application/xhtml+xml';
        const xml = mediaType && /^(application|text)\/(?:rss\+|atom\+)?xml$/.test(mediaType);
        if (
          status !== 200 ||
          !(html || (discovery && xml)) ||
          (length && Number(length) > maxPageBytes)
        ) {
          response.destroy();
          reject(sourceError('EDITORIAL_SOURCE_UNREADABLE'));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        response.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > maxPageBytes) {
            response.destroy(sourceError('EDITORIAL_SOURCE_TOO_LARGE'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => resolve({ body: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

export function attr(node: Tree.Element, name: string): string {
  return node.attrs.find((attribute) => attribute.name === name)?.value ?? '';
}

export function elements(root: Tree.Node, omit: ReadonlySet<string> = new Set()): Tree.Element[] {
  const found: Tree.Element[] = [];
  const nodes = [root];
  while (nodes.length) {
    const node = nodes.pop()!;
    if ('tagName' in node) {
      if (
        omit.has(node.tagName) ||
        attr(node, 'aria-hidden') === 'true' ||
        node.attrs.some((item) => item.name === 'hidden')
      )
        continue;
      found.push(node);
    }
    if ('childNodes' in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) {
        nodes.push(node.childNodes[index]!);
      }
    }
  }
  return found;
}

function plain(root: Tree.Node): string {
  const parts: string[] = [];
  const nodes = [root];
  while (nodes.length) {
    const node = nodes.pop()!;
    if ('value' in node && node.nodeName === '#text') parts.push(node.value);
    if ('tagName' in node && omitted.has(node.tagName)) continue;
    if ('childNodes' in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index--)
        nodes.push(node.childNodes[index]!);
    }
  }
  return tidy(parts.join(' '));
}

function tidy(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

function storyText(elements: Tree.Element[]) {
  const blocks = new Set<string>();
  for (const element of elements) {
    if (element.tagName !== 'p' && element.tagName !== 'li') continue;
    let parent = element.parentNode;
    while (parent && !('tagName' in parent && parent.tagName === 'li')) {
      parent = 'parentNode' in parent ? parent.parentNode : null;
    }
    if (parent) continue;
    const text = plain(element);
    if (text) blocks.add(text);
  }
  return [...blocks].join('\n\n');
}

const omitted = new Set([
  'script',
  'style',
  'nav',
  'aside',
  'footer',
  'form',
  'button',
  'noscript',
  'template',
]);

function structuredArticle(
  value: unknown,
): { articleBody?: unknown; headline?: unknown; datePublished?: unknown; image?: unknown } | null {
  const queue = [value];
  while (queue.length) {
    const entry = queue.pop();
    if (Array.isArray(entry)) {
      for (const item of entry) queue.push(item);
    } else if (entry && typeof entry === 'object') {
      const item = entry as Record<string, unknown>;
      const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
      if (
        types.some(
          (type) => typeof type === 'string' && /(?:NewsArticle|BlogPosting|Article)$/.test(type),
        )
      )
        return item;
      if (item['@graph']) queue.push(item['@graph']);
    }
  }
  return null;
}

function structuredImageLinks(value: unknown) {
  const entries = Array.isArray(value) ? value : [value];
  return entries.slice(0, 8).flatMap((entry: unknown): string[] => {
    if (typeof entry === 'string') return [entry];
    if (!entry || typeof entry !== 'object') return [];
    const { contentUrl, url } = entry as Record<string, unknown>;
    return [contentUrl, url].filter((link): link is string => typeof link === 'string');
  });
}

function articleImageUrls(values: string[], page: URL) {
  const urls = new Set<string>();
  for (const value of values) {
    if (!value || value.length > 2048) continue;
    let url: URL;
    try {
      url = new URL(value, page);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) continue;
    url.hash = '';
    if (url.href.length <= 2048) urls.add(url.href);
    if (urls.size === 4) break;
  }
  return [...urls];
}

export function parseEditorialSource(html: string, url: URL): EditorialSource {
  const doc = parse(html);
  const tags = elements(doc);
  const meta = (name: string) =>
    tags.find(
      (tag) =>
        tag.tagName === 'meta' &&
        (attr(tag, 'property') === name ||
          attr(tag, 'name') === name ||
          attr(tag, 'itemprop') === name),
    );
  const metaText = (name: string) => {
    const tag = meta(name);
    return tag ? tidy(attr(tag, 'content')) : '';
  };
  let structured: ReturnType<typeof structuredArticle> = null;
  for (const tag of tags.filter(
    (node) => node.tagName === 'script' && attr(node, 'type') === 'application/ld+json',
  )) {
    const script = tag.childNodes.map((node) => ('value' in node ? node.value : '')).join('');
    try {
      structured = structuredArticle(JSON.parse(script));
      if (structured) break;
    } catch {
      continue;
    }
  }
  const articleNode = tags.find((node) => node.tagName === 'article');
  const main = articleNode ?? tags.find((node) => node.tagName === 'main');
  const articleElements = main ? elements(main, omitted) : [];
  const headline = tags.find((node) => node.tagName === 'h1');
  const title = tidy(
    typeof structured?.headline === 'string'
      ? structured.headline
      : metaText('og:title') || (headline ? plain(headline) : ''),
  );
  const content =
    typeof structured?.articleBody === 'string'
      ? tidy(structured.articleBody)
      : storyText(articleElements);
  if (title.length < 5 || content.length < 100) throw sourceError('EDITORIAL_SOURCE_NO_ARTICLE');
  const publishedTimeTag =
    articleNode &&
    elements(articleNode, omitted).find(
      (tag) =>
        tag.tagName === 'time' &&
        (attr(tag, 'itemprop') === 'datePublished' ||
          attr(tag, 'class').split(/\s+/).includes('published')),
    );
  const publishedAt = [
    structured?.datePublished,
    metaText('article:published_time'),
    metaText('datePublished'),
    publishedTimeTag && attr(publishedTimeTag, 'datetime'),
  ]
    .flatMap((value) => {
      const time = typeof value === 'string' ? publicationTime(value) : undefined;
      return time === undefined ? [] : [time];
    })
    .sort((a, b) => a - b)[0];
  const imageUrls = articleImageUrls(
    [
      ...structuredImageLinks(structured?.image),
      ...[
        'og:image:secure_url',
        'og:image',
        'og:image:url',
        'twitter:image',
        'twitter:image:src',
      ].map(metaText),
      ...articleElements
        .filter((node) => node.tagName === 'img')
        .slice(0, 8)
        .flatMap((node) =>
          ['data-src', 'data-original', 'src'].map((name) => attr(node, name).trim()),
        ),
    ],
    url,
  );
  return {
    url: url.href,
    name: (metaText('og:site_name') || url.hostname).slice(0, 160),
    title: title.slice(0, 250),
    content: content.slice(0, 24_000),
    ...(publishedAt === undefined ? {} : { publishedAt: new Date(publishedAt).toISOString() }),
    ...(imageUrls.length ? { imageUrls } : {}),
  };
}

export async function fetchEditorialDocument(
  initial: URL,
  hosts: ReadonlySet<string>,
  discovery: boolean,
) {
  let url = initial;
  const signal = AbortSignal.timeout(9000);
  try {
    for (let hop = 0; hop <= 3; hop++) {
      const page = await getPage(url, signal, discovery);
      if (!page.redirect) return { body: page.body, url };
      url = approvedSource(new URL(page.redirect, url).href, hosts);
    }
    throw sourceError('EDITORIAL_SOURCE_REDIRECT_LIMIT');
  } catch (error) {
    if (error instanceof HttpException) throw error;
    throw sourceError('EDITORIAL_SOURCE_UNAVAILABLE', 502);
  }
}

export async function fetchEditorialSource(initial: URL, hosts: ReadonlySet<string>) {
  const { body, url } = await fetchEditorialDocument(initial, hosts, false);
  return parseEditorialSource(body, url);
}
