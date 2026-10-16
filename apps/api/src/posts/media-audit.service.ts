import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { securityEvents } from '@sosyospark/database';
import type { DatabaseClient } from '@sosyospark/database';
import type { AppLogger } from '../logging/logger.js';
import { APP_LOGGER, DATABASE_CLIENT } from '../tokens.js';

export interface InvalidMediaEvent {
  userId: string | null;
  surface: string;
  reason: string;
  declaredMimeType: string | null | undefined;
  sizeBytes: number | undefined;
  filename?: string | null;
  correlationId?: string | null;
}

/**
 * Format dışı veya bozuk medya yükleme girişimlerini güvenlik olayı olarak kaydeder.
 * Kullanıcıya anlaşılır bir hata gösterilirken arka planda denetim izi bırakır.
 */
@Injectable()
export class MediaAuditService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(APP_LOGGER) private readonly logger: AppLogger,
  ) {}

  async recordInvalidMedia(event: InvalidMediaEvent): Promise<void> {
    const auditEvent = {
      userId: event.userId,
      eventType: 'media.invalid_format',
      outcome: 'denied' as const,
      correlationId: event.correlationId ?? randomUUID(),
      metadata: {
        surface: event.surface,
        reason: event.reason,
        declaredMimeType: event.declaredMimeType ?? null,
        sizeBytes: event.sizeBytes ?? null,
        filename: event.filename ?? null,
      },
    };
    try {
      await this.database.db.insert(securityEvents).values(auditEvent);
    } catch {
      // Preserve the denied attempt in operational logs if the audit database
      // is unavailable; never silently report a successfully recorded attempt.
      this.logger.error({ eventType: 'media.audit_persistence_failed', auditEvent });
      throw new HttpException(
        { code: 'UPLOAD_AUDIT_UNAVAILABLE', message: 'Upload audit is unavailable' },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
