import { createHash } from 'node:crypto';

export function coverUrl(userId: string, key: string | null | undefined): string | null {
  return key
    ? `/api/v1/profile/cover/${userId}?v=${createHash('sha256').update(key).digest('hex').slice(0, 16)}`
    : null;
}
