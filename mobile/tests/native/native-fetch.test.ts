import { nativeFetch } from '../../src/native-fetch';

const mockTransport = jest.fn();
jest.mock('expo/fetch', () => ({ fetch: (...args: unknown[]) => mockTransport(...args) }));
jest.mock('../../src/runtime', () => ({
  API_ORIGIN: 'https://sosyospark.com',
  getSession: jest.fn(async () => ({
    cookieName: '__Host-sosyospark_session',
    token: 'fixture-token',
  })),
  expireFailedSession: jest.fn(),
}));
beforeEach(() => {
  jest.useFakeTimers();
  mockTransport.mockReset();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

it('keeps body cancellation connected after the response headers arrive', async () => {
  mockTransport.mockResolvedValue({ status: 200, ok: true, headers: new Headers() });
  const owner = new AbortController();
  await nativeFetch('/api/v1/organizations/mine', {
    signal: owner.signal,
    headers: { Authorization: 'unsafe', Cookie: 'unsafe' },
  });
  const options = mockTransport.mock.calls[0]![1] as RequestInit;
  expect(new Headers(options.headers).get('Authorization')).toBeNull();
  expect(new Headers(options.headers).get('Cookie')).toBe(
    '__Host-sosyospark_session=fixture-token',
  );
  expect(options.signal?.aborted).toBe(false);
  owner.abort();
  expect(options.signal?.aborted).toBe(true);
});
it('bounds response-body time and rejects foreign destinations before attaching credentials', async () => {
  mockTransport.mockResolvedValue({ status: 200, ok: true, headers: new Headers() });
  await nativeFetch('/api/v1/profile/me');
  const options = mockTransport.mock.calls[0]![1] as RequestInit;
  jest.advanceTimersByTime(30000);
  expect(options.signal?.aborted).toBe(true);
  await expect(nativeFetch('https://foreign.example/api/v1/profile/me')).rejects.toThrow(
    'Invalid API destination',
  );
  expect(mockTransport).toHaveBeenCalledTimes(1);
});
it('leaves an SSE stream open beyond the ordinary body deadline until its owner aborts', async () => {
  mockTransport.mockResolvedValue({
    status: 200,
    ok: true,
    headers: new Headers({ 'Content-Type': 'text/event-stream' }),
  });
  const owner = new AbortController();
  await nativeFetch('/api/v1/realtime/stream', { signal: owner.signal });
  const options = mockTransport.mock.calls[0]![1] as RequestInit;
  jest.advanceTimersByTime(60000);
  expect(options.signal?.aborted).toBe(false);
  owner.abort();
  expect(options.signal?.aborted).toBe(true);
});
