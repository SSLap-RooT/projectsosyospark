import { headers } from 'next/headers';

/**
 * Absolute site origin for sitemap/robots output. Prefers the proxy headers set
 * by Cloudflare so crawler-facing files always carry the public host, and falls
 * back to the raw host for local and origin-direct requests.
 */
export async function siteOrigin(): Promise<string> {
  const store = await headers();
  const proto = store.get('x-forwarded-proto') ?? 'https';
  const host = store.get('x-forwarded-host') ?? store.get('host') ?? '127.0.0.1:3000';
  return `${proto}://${host}`.replace(/\/$/, '');
}

/** Minimal XML text escaping for values placed in sitemap nodes. */
export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
