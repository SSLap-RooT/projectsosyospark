import { describe, expect, it } from 'vitest';
import { badgeIconUrl } from './badge-icon-url.js';

describe('badge icon versions', () => {
  it('changes the browser resource on replacement without exposing storage keys', () => {
    const first = badgeIconUrl('badge', 'private/key/first.webp');
    expect(first).toMatch(/^\/api\/v1\/badges\/badge\/icon\?v=[a-f0-9]{20}$/);
    expect(first).toBe(badgeIconUrl('badge', 'private/key/first.webp'));
    expect(first).not.toBe(badgeIconUrl('badge', 'private/key/replacement.webp'));
    expect(first).not.toContain('private');
    expect(badgeIconUrl('badge', null)).toBeNull();
    expect(badgeIconUrl('badge', 'key', '/api/v1/passport/share/share-id/badges')).toContain(
      '/passport/share/share-id/badges/badge/icon?v=',
    );
  });
});
