import { describe, expect, it, vi } from 'vitest';
import { MediaAuditService } from './media-audit.service.js';

const event = {
  userId: 'user-id',
  surface: '/api/v1/profile/avatar',
  reason: 'mime_not_allowed',
  declaredMimeType: 'image/svg+xml',
  sizeBytes: 6,
  filename: 'avatar.svg',
  correlationId: 'request-id',
};

describe('MediaAuditService', () => {
  it('persists the denied attempt with the user and request identity', async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    const logger = { error: vi.fn() };
    const audit = new MediaAuditService(
      { db: { insert: () => ({ values }) } } as never,
      logger as never,
    );
    await audit.recordInvalidMedia(event);
    expect(values).toHaveBeenCalledWith({
      userId: event.userId,
      eventType: 'media.invalid_format',
      outcome: 'denied',
      correlationId: event.correlationId,
      metadata: {
        surface: event.surface,
        reason: event.reason,
        declaredMimeType: event.declaredMimeType,
        sizeBytes: event.sizeBytes,
        filename: event.filename,
      },
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('retains an operational audit trail and surfaces failed database persistence', async () => {
    const values = vi.fn().mockRejectedValue(new Error('database unavailable: sensitive details'));
    const logger = { error: vi.fn() };
    const audit = new MediaAuditService(
      { db: { insert: () => ({ values }) } } as never,
      logger as never,
    );
    await expect(audit.recordInvalidMedia(event)).rejects.toMatchObject({ status: 503 });
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'media.audit_persistence_failed',
        auditEvent: expect.objectContaining({ userId: event.userId, outcome: 'denied' }),
      }),
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('sensitive details');
  });
});
