import {
  authDiscoveryResponseSchema,
  discoveryLocationResponseSchema,
  type AuthDiscoveryQuery,
} from '@sosyospark/contracts';

export async function fetchAuthDiscovery(input: AuthDiscoveryQuery, signal: AbortSignal) {
  const query = new URLSearchParams({ provinceId: input.provinceId });
  if (input.districtId) query.set('districtId', input.districtId);
  const response = await fetch(`/api/v1/public/discovery/events?${query}`, {
    credentials: 'omit',
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new Error('Discovery unavailable');
  return authDiscoveryResponseSchema.parse(await response.json());
}

export async function resolveDiscoveryLocation(
  latitude: number,
  longitude: number,
  signal: AbortSignal,
) {
  const response = await fetch('/api/v1/locations/discovery/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    cache: 'no-store',
    signal,
    body: JSON.stringify({ latitude, longitude }),
  });
  if (!response.ok) throw new Error('Location unavailable');
  return discoveryLocationResponseSchema.parse(await response.json());
}
