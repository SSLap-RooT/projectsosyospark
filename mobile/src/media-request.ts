import type { StoredSession } from './api-client';

export function checkedSvg(value: string): string {
  if (!/<svg\b/i.test(value) || /<!DOCTYPE|<!ENTITY|<script|<foreignObject|@import/i.test(value))
    throw new Error('Unsupported SVG content');
  for (const match of value.matchAll(/(?:href\s*=\s*["']([^"']*)["']|url\(\s*["']?([^\s"')]+))/gi))
    if (!(match[1] ?? match[2])?.startsWith('#')) throw new Error('External SVG reference');
  return value;
}

// Media endpoints have the same session protection as JSON endpoints. Native
// Image/Video requests do not pass through createApiClient or its cookie header.
export function mediaRequest(origin: string, value: string, session: StoredSession | null) {
  const base = new URL(origin);
  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    base.pathname !== '/' ||
    base.search ||
    base.hash
  )
    throw new Error('Invalid media origin');
  const url = new URL(value, base);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw new Error('Invalid media URL');
  const privateMedia =
    url.origin === base.origin &&
    url.pathname.startsWith('/api/v1/') &&
    !url.pathname.startsWith('/api/v1/public/') &&
    !/^\/api\/v1\/passport\/share\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(?:avatar|badges\/[^/]+\/icon)$/i.test(
      url.pathname,
    );
  const headers: Record<string, string> = {};
  if (privateMedia) {
    if (
      !session ||
      !/^(?:__Host-)?sosyospark_session$/.test(session.cookieName) ||
      !session.token ||
      /[\r\n;]/.test(session.token)
    )
      throw new Error('Media session required');
    headers.Cookie = `${session.cookieName}=${session.token}`;
    headers.Origin = base.origin;
  }
  return { url: url.toString(), headers };
}

export async function streamMedia(options: {
  origin: string;
  value: string;
  session: StoredSession | null;
  kind: 'image' | 'video';
  signal: AbortSignal;
  transport: typeof fetch;
  write: (bytes: Uint8Array) => Promise<void>;
}) {
  const request = mediaRequest(options.origin, options.value, options.session);
  const response = await options.transport(request.url, {
    headers: request.headers,
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal: options.signal,
  });
  if (!response.ok || response.redirected) {
    await response.body?.cancel().catch(() => {});
    throw new Error('Media unavailable');
  }
  const type = response.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
  const allowed =
    options.kind === 'image'
      ? ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml']
      : ['video/mp4', 'video/webm'];
  if (!type || !allowed.includes(type) || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw new Error('Invalid media response');
  }
  const limit = (options.kind === 'image' ? 20 : 256) * 1024 * 1024;
  if (Number(response.headers.get('Content-Length')) > limit) {
    await response.body.cancel().catch(() => {});
    throw new Error('Media too large');
  }
  const reader = response.body.getReader();
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      options.signal.throwIfAborted();
      size += value.byteLength;
      if (size > limit) throw new Error('Media too large');
      await options.write(value);
    }
    if (!size) throw new Error('Empty media response');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return type;
}
