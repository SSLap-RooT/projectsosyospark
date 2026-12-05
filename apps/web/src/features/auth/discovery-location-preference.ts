import { authDiscoveryQuerySchema, type AuthDiscoveryQuery } from '@sosyospark/contracts';

export const DISCOVERY_LOCATION_KEY = 'ss-auth-discovery-location-v1';

export function readDiscoveryLocation(): AuthDiscoveryQuery | null {
  try {
    const saved = authDiscoveryQuerySchema.safeParse(
      JSON.parse(localStorage.getItem(DISCOVERY_LOCATION_KEY) ?? 'null'),
    );
    return saved.success ? saved.data : null;
  } catch {
    return null;
  }
}

export function rememberDiscoveryLocation(location: AuthDiscoveryQuery) {
  try {
    localStorage.setItem(DISCOVERY_LOCATION_KEY, JSON.stringify(location));
  } catch {
    // The device may have storage disabled.
  }
}
