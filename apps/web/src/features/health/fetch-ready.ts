import { healthReadyResponseSchema } from '@sosyospark/contracts';

export type ReadyUiState = 'loading' | 'ready' | 'unavailable';

const DEFAULT_TIMEOUT_MS = 4000;

export async function fetchReadyState(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ReadyUiState> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl('/api/v1/health/ready', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });

    const json: unknown = await response.json();
    const parsed = healthReadyResponseSchema.safeParse(json);

    if (!parsed.success) {
      return 'unavailable';
    }

    if (!response.ok || parsed.data.status !== 'ready') {
      return 'unavailable';
    }

    return 'ready';
  } catch {
    return 'unavailable';
  } finally {
    clearTimeout(timer);
  }
}
