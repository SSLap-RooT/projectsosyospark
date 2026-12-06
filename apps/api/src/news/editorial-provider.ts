import { DEFAULT_EDITORIAL_AI_BASE_URL } from '@sosyospark/contracts';
import { lookup, Resolver } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { editorialError } from './editorial-error.js';
import { publicSourceIp } from './editorial-source.js';

const ipv6Global = new BlockList();
ipv6Global.addSubnet('2000::', 3, 'ipv6');
const ipv6Special = new BlockList();
for (const [address, prefix] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  ipv6Special.addSubnet(address, prefix, 'ipv6');
}

export function normalizeEditorialEndpoint(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw editorialError('EDITORIAL_ENDPOINT_INVALID');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw editorialError('EDITORIAL_ENDPOINT_INVALID');
  }
  const path = url.pathname
    .replace(/\/+$/, '')
    .replace(/\/(?:chat\/completions|images(?:\/generations)?)$/, '');
  if (url.origin === 'https://openrouter.ai' && (!path || path === '/v1'))
    return DEFAULT_EDITORIAL_AI_BASE_URL;
  if (!path) return `${url.origin}/v1`;
  if (!/^(?:\/[a-z\d_.-]+)*\/v1$/i.test(path)) throw editorialError('EDITORIAL_ENDPOINT_INVALID');
  return `${url.origin}${path}`;
}

export function assertEditorialEndpointAllowed(endpoint: string, trustedPrivate: boolean) {
  const url = new URL(endpoint);
  if (trustedPrivate) return;
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (
    url.protocol !== 'https:' ||
    (!isIP(hostname) &&
      (!hostname.includes('.') || /\.(?:local|localhost|internal|lan|home)\.?$/i.test(hostname)))
  ) {
    throw editorialError('EDITORIAL_ENDPOINT_NOT_ALLOWED');
  }
  if (isIP(hostname)) assertPublicAddresses([hostname]);
}

function assertPublicAddresses(addresses: string[]) {
  const ipv4 = addresses.filter((ip) => isIP(ip) === 4);
  const ipv6 = addresses.filter((ip) => isIP(ip) === 6);
  if (ipv6.some((ip) => !ipv6Global.check(ip, 'ipv6') || ipv6Special.check(ip, 'ipv6'))) {
    throw editorialError('EDITORIAL_ENDPOINT_NOT_ALLOWED');
  }
  try {
    if (ipv4.length) publicSourceIp(ipv4);
  } catch {
    throw editorialError('EDITORIAL_ENDPOINT_NOT_ALLOWED');
  }
  const member = ipv4[0] ?? ipv6[0];
  if (!member) throw editorialError('EDITORIAL_ENDPOINT_UNREACHABLE', 502);
  return member;
}

async function pinnedAddress(url: URL, trustedPrivate: boolean) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (trustedPrivate) return isIP(host) ? host : (await lookup(host)).address;
  if (url.protocol !== 'https:' || url.username || url.password)
    throw editorialError('EDITORIAL_ENDPOINT_NOT_ALLOWED');
  if (isIP(host)) return assertPublicAddresses([host]);
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  const resolutions = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]);
  return assertPublicAddresses(
    resolutions.flatMap((record) => (record.status === 'fulfilled' ? record.value : [])),
  );
}

type ProviderRequest = {
  timeout: number;
  limit: number;
  trustedPrivate?: boolean;
  apiKey?: string;
  json?: { apiKey: string; input: object };
};

/** Resolve once and dial the checked address. TLS still authenticates the provider hostname. */
export async function requestEditorialProvider(url: URL, options: ProviderRequest) {
  const signal = AbortSignal.timeout(options.timeout);
  if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) {
    throw editorialError('EDITORIAL_ENDPOINT_NOT_ALLOWED');
  }
  const address = await pinnedAddress(url, options.trustedPrivate ?? false);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const body = options.json && JSON.stringify(options.json.input);
  const key = options.json?.apiKey ?? options.apiKey;
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise<{ status: number; body: Buffer; location?: string }>((resolve, reject) => {
    const req = request(
      {
        host: address,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        ...(url.protocol === 'https:' && !isIP(hostname) ? { servername: hostname } : {}),
        path: url.pathname + url.search,
        method: options.json ? 'POST' : 'GET',
        agent: false,
        signal,
        headers: {
          Host: url.host,
          Accept: key ? 'application/json' : 'image/*',
          ...(key ? { Authorization: `Bearer ${key}` } : {}),
          ...(body
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
              }
            : {}),
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        response.on('error', reject);
        if (status < 200 || status >= 300) {
          resolve({ status, body: Buffer.alloc(0), ...(location ? { location } : {}) });
          response.destroy();
          return;
        }
        if (Number(response.headers['content-length']) > options.limit) {
          response.destroy(new Error('Provider response exceeds limit'));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > options.limit) {
            response.destroy(new Error('Provider response exceeds limit'));
          } else {
            chunks.push(chunk);
          }
        });
        response.on('end', () => resolve({ status, body: Buffer.concat(chunks, size) }));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

async function downloadImage(
  initial: URL,
  options: { deadline: number; trustedOrigin?: string; sourcePhoto?: boolean },
) {
  let url = initial;
  for (let hop = 0; hop < 3; hop += 1) {
    const timeout = options.deadline - Date.now();
    if (timeout <= 0) break;
    if (options.sourcePhoto) {
      assertEditorialEndpointAllowed(url.href, false);
      if (url.port || url.href.length > 2048) break;
    }
    const response = await requestEditorialProvider(url, {
      timeout,
      limit: 8 * 1024 * 1024,
      trustedPrivate: url.origin === options.trustedOrigin,
    });
    if (response.status === 200) return response.body;
    if (!response.location || ![301, 302, 303, 307, 308].includes(response.status)) break;
    url = new URL(response.location, url);
  }
  throw editorialError('EDITORIAL_IMAGE_UNAVAILABLE', 502);
}

export function downloadEditorialImage(value: string, endpoint: string, trustedPrivate: boolean) {
  return downloadImage(new URL(value, `${endpoint}/`), {
    deadline: Date.now() + 6000,
    ...(trustedPrivate ? { trustedOrigin: new URL(endpoint).origin } : {}),
  });
}

export function downloadEditorialSourceImage(value: string, deadline: number) {
  return downloadImage(new URL(value), {
    sourcePhoto: true,
    deadline: Math.min(deadline, Date.now() + 4000),
  });
}
