export interface SessionExpiryWindows {
  absoluteExpiresAt: Date;
  idleExpiresAt: Date;
}

export function computeSessionExpiry(
  now: Date,
  absoluteTtlSeconds: number,
  idleTtlSeconds: number,
): SessionExpiryWindows {
  return {
    absoluteExpiresAt: new Date(now.getTime() + absoluteTtlSeconds * 1000),
    idleExpiresAt: new Date(now.getTime() + idleTtlSeconds * 1000),
  };
}

export function isSessionExpired(params: {
  now: Date;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  revokedAt: Date | null;
}): boolean {
  if (params.revokedAt) {
    return true;
  }
  if (params.now.getTime() >= params.expiresAt.getTime()) {
    return true;
  }
  if (params.now.getTime() >= params.absoluteExpiresAt.getTime()) {
    return true;
  }
  return false;
}

export function nextIdleExpiry(now: Date, absoluteExpiresAt: Date, idleTtlSeconds: number): Date {
  const idle = new Date(now.getTime() + idleTtlSeconds * 1000);
  return idle.getTime() < absoluteExpiresAt.getTime() ? idle : absoluteExpiresAt;
}

export function shouldUpdateLastSeen(
  lastSeenAt: Date,
  now: Date,
  throttleSeconds: number,
): boolean {
  if (throttleSeconds <= 0) {
    return true;
  }
  return now.getTime() - lastSeenAt.getTime() >= throttleSeconds * 1000;
}
