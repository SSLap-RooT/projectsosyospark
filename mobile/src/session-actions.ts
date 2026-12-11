export async function endNativeSession(actions: {
  unregisterDevice: () => Promise<unknown>;
  revokeSession: () => Promise<unknown>;
  clearLocalSession: () => Promise<unknown>;
}) {
  // Revoking the authoritative session also stops queued device delivery.
  // Device cleanup may be unavailable when the mobile feature is disabled.
  await actions.unregisterDevice().catch(() => undefined);
  await actions.revokeSession();
  await actions.clearLocalSession();
}
