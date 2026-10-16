import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { securityEvents } from '@sosyospark/database';
import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';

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
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async recordInvalidMedia(event: InvalidMediaEvent): Promise<void> {
    try {
      await this.database.db.insert(securityEvents).values({
        userId: event.userId,
        eventType: 'media.invalid_format',
        outcome: 'denied',
        correlationId: event.correlationId ?? randomUUID(),
        metadata: {
          surface: event.surface,
          reason: event.reason,
          declaredMimeType: event.declaredMimeType ?? null,
          sizeBytes: event.sizeBytes ?? null,
          filename: event.filename ?? null,
        },
      });
    } catch {
      // Audit kaydı yazılamazsa kullanıcı akışını bozmamak için sessizce geçilir.
    }
  }
}
