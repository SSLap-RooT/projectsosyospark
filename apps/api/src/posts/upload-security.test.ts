import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { UploadSecurityInterceptor } from './upload-security.interceptor.js';
import {
  detectedUploadKind,
  extensionMatchesMime,
  fileExtension,
  isAllowedUploadExtension,
  isAllowedUploadMime,
  isUploadPath,
} from './upload-security.js';

function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('upload security', () => {
  it('recognizes every supported public file type and rejects others', () => {
    for (const extension of ['pdf', 'jpg', 'jpeg', 'png', 'mp4', 'm4a', 'mov', 'flv']) {
      expect(isAllowedUploadExtension(extension)).toBe(true);
    }
    expect(isAllowedUploadExtension('svg')).toBe(false);
    expect(isAllowedUploadMime('image/webp')).toBe(false);
    expect(extensionMatchesMime('jpeg', 'image/jpeg')).toBe(true);
    expect(extensionMatchesMime('png', 'image/jpeg')).toBe(false);
    expect(fileExtension('photo%20one.JPEG')).toBe('jpeg');
  });

  it('checks signatures and covers all upload surfaces', () => {
    expect(detectedUploadKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image');
    expect(detectedUploadKind(Buffer.from('%PDF-1.7'))).toBe('pdf');
    expect(detectedUploadKind(Buffer.from('FLV\x01'))).toBe('video');
    expect(isUploadPath('/api/v1/profile/avatar')).toBe(true);
    expect(isUploadPath('/api/v1/organizations/id/documents')).toBe(true);
    expect(isUploadPath('/api/v1/posts')).toBe(false);
  });

  it('audits a forbidden upload with the authenticated user before rejecting it', async () => {
    const recordInvalidMedia = vi.fn().mockResolvedValue(undefined);
    const interceptor = new UploadSecurityInterceptor({ recordInvalidMedia } as never);
    const request = {
      method: 'POST',
      url: '/api/v1/profile/avatar',
      body: Buffer.from('<svg/>'),
      auth: { user: { id: '4fd7d225-c2db-402c-8b56-e37f4e93d65d' } },
      header: (name: string) =>
        ({
          'content-type': 'image/svg+xml',
          'x-upload-filename': 'avatar.svg',
          'x-request-id': 'request-1',
        })[name.toLowerCase()],
    };
    const next: CallHandler = { handle: () => of('ok') };

    await expect(interceptor.intercept(contextFor(request), next)).rejects.toMatchObject({
      status: 415,
    });
    expect(recordInvalidMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: '4fd7d225-c2db-402c-8b56-e37f4e93d65d',
        filename: 'avatar.svg',
        reason: 'mime_not_allowed',
      }),
    );
  });
});
