import { createHash } from 'node:crypto';

export function badgeIconUrl(slug: string, key: string | null, base = '/api/v1/badges') {
  if (!key) return null;
  const version = createHash('sha256').update(key).digest('hex').slice(0, 20);
  return `${base}/${encodeURIComponent(slug)}/icon?v=${version}`;
}
