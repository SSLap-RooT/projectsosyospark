import { describe, expect, it } from 'vitest';
import { safeAuditMetadata } from './admin-audit-safety.js';

describe('admin audit safety', () => {
  it('keeps useful decisions and public changes but excludes private content and credentials', () => {
    const safe = safeAuditMetadata({
      reason: 'Policy decision',
      before: {
        status: 'pending',
        title: 'Local event',
        password: 'private-password',
        message: 'private-message',
        secret: 'private-key',
      },
      after: { status: 'active' },
      token: 'private-token',
      documentContent: 'private-document',
      body: 'private-body',
      arbitrary: 'private-unknown',
    });
    expect(safe).toEqual({
      reason: 'Policy decision',
      before: { status: 'pending', title: 'Local event' },
      after: { status: 'active' },
    });
    expect(JSON.stringify(safe)).not.toContain('private-');
  });
  it('bounds text, arrays and dates in immutable audit snapshots', () => {
    expect(
      safeAuditMetadata({
        reason: 'a'.repeat(3000),
        fields: Array.from({ length: 90 }, () => 'status'),
        before: { starts_at: new Date('2026-10-24T10:00:00Z') },
      }),
    ).toEqual({
      reason: 'a'.repeat(2000),
      fields: Array.from({ length: 50 }, () => 'status'),
      before: { starts_at: '2026-10-24T10:00:00.000Z' },
    });
  });
});
