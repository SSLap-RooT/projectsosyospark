import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import { MediaAuditService } from './media-audit.service.js';
import {
  detectedUploadKind,
  extensionMatchesMime,
  fileExtension,
  isAllowedUploadExtension,
  isAllowedUploadMime,
  isOrganizationDocumentPath,
  isUploadPath,
  kindForMime,
  normalizedMimeType,
  requestPath,
} from './upload-security.js';

type AuthenticatedRequest = Request & { auth?: { user?: { id?: string } } };

@Injectable()
export class UploadSecurityInterceptor implements NestInterceptor {
  constructor(@Inject(MediaAuditService) private readonly audit: MediaAuditService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const path = requestPath(request);
    if (request.method !== 'POST' || !isUploadPath(path)) return next.handle();

    const mimeType = normalizedMimeType(request.header('content-type'));
    const filename = request.header('x-upload-filename');
    const extension = fileExtension(filename);
    const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
    let reason: string | null = null;

    if (!mimeType || !isAllowedUploadMime(mimeType)) reason = 'mime_not_allowed';
    else if (filename && !isAllowedUploadExtension(extension)) reason = 'extension_not_allowed';
    else if (extension && !extensionMatchesMime(extension, mimeType))
      reason = 'extension_mime_mismatch';
    else if (body.length === 0) reason = 'empty_or_unparsed_body';
    else if (detectedUploadKind(body) !== kindForMime(mimeType)) reason = 'signature_mime_mismatch';
    else if (!isOrganizationDocumentPath(path) && kindForMime(mimeType) === 'pdf') {
      reason = 'pdf_not_allowed_on_surface';
    }

    if (reason) {
      await this.audit.recordInvalidMedia({
        userId: request.auth?.user?.id ?? null,
        surface: path,
        reason,
        declaredMimeType: mimeType,
        filename: filename ?? null,
        sizeBytes: body.length,
        correlationId: request.header('x-request-id') ?? null,
      });
      throw new HttpException(
        {
          code: 'UPLOAD_FILE_TYPE_FORBIDDEN',
          message: 'Only PDF, JPG, JPEG, PNG, WebP, HEIC, MP4, M4A, MOV and FLV files are allowed',
        },
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      );
    }

    return next.handle();
  }
}
