import { fetch as expoFetch } from 'expo/fetch';
import { API_ORIGIN, getSession, expireFailedSession } from './runtime';
const transport = expoFetch as unknown as typeof fetch;

/** Transport for the shared web-reference API operations. UI remains native. */
export async function nativeFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input), API_ORIGIN);
  if (
    url.origin !== new URL(API_ORIGIN).origin ||
    url.username ||
    url.password ||
    url.hash ||
    !url.pathname.startsWith('/api/v1/')
  )
    throw new Error('Invalid API destination');
  const session = await getSession();
  const headers = new Headers(init.headers);
  headers.delete('Cookie');
  headers.delete('Authorization');
  headers.set('Origin', new URL(API_ORIGIN).origin);
  if (session) {
    if (
      !/^(?:__Host-)?sosyospark_session$/.test(session.cookieName) ||
      !session.token ||
      /[\r\n;]/.test(session.token)
    )
      throw new Error('Invalid stored session');
    headers.set('Cookie', `${session.cookieName}=${session.token}`);
  }
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cleanup = () => {
    if (timer) clearTimeout(timer);
    init.signal?.removeEventListener('abort', abort);
  };
  const abort = () => {
    controller.abort();
    cleanup();
  };
  // Keep cancellation connected while callers consume/stream the body. Clearing
  // it on receipt of headers left stalled document downloads uncancellable.
  timer = setTimeout(abort, init.body instanceof Blob ? 300_000 : 30_000);
  init.signal?.addEventListener('abort', abort, { once: true });
  if (init.signal?.aborted) abort();
  try {
    const response = await transport(url.toString(), {
      ...init,
      headers,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    });
    if (response.status === 401 && session) await expireFailedSession(session);
    if (
      init.signal &&
      response.ok &&
      response.headers.get('content-type')?.includes('text/event-stream')
    ) {
      clearTimeout(timer);
      timer = undefined; // Stream owner aborts on EOF/background/logout.
    }
    return response as unknown as Response;
  } catch (error) {
    cleanup();
    throw error;
  }
}
