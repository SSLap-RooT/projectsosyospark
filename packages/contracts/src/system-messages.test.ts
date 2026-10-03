import { describe, expect, it } from 'vitest';
import { systemMessagesQuerySchema } from './system-messages.js';

describe('system message query booleans', () => {
  it('keeps explicit false false for inbox requests', () => {
    expect(systemMessagesQuerySchema.parse({ archived: 'false', unread: 'false' })).toMatchObject({
      archived: false,
      unread: false,
    });
    expect(systemMessagesQuerySchema.parse({ archived: false, unread: 'true' })).toMatchObject({
      archived: false,
      unread: true,
    });
  });
  it('rejects invalid boolean strings', () => {
    expect(systemMessagesQuerySchema.safeParse({ unread: 'yes' }).success).toBe(false);
  });
});
