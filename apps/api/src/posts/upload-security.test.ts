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
  requestPath,
} from './upload-security.js';

/** Minimal RIFF/WEBP header, which is all the signature check reads. */
function webpBuffer(): Buffer {
  return Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
}

/** Minimal ISO-BMFF `ftyp` box carrying the iPhone HEIC brand. */
function heicBuffer(): Buffer {
  return Buffer.concat([
    Buffer.from([0, 0, 0, 0x1c]),
    Buffer.from('ftyp'),
    Buffer.from('heic'),
    Buffer.alloc(4),
    Buffer.from('mif1'),
  ]);
}

function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('upload security', () => {
  it('recognizes every supported public file type and rejects others', () => {
    for (const extension of [
      'pdf',
      'jpg',
      'jpeg',
      'png',
      'webp',
      'heic',
      'heif',
      'mp4',
      'm4a',
      'mov',
      'flv',
    ]) {
      expect(isAllowedUploadExtension(extension), extension).toBe(true);
    }
    expect(isAllowedUploadExtension('svg')).toBe(false);
    // Phone galleries hand over HEIC/WebP; both used to be rejected outright.
    expect(isAllowedUploadMime('image/webp')).toBe(true);
    expect(isAllowedUploadMime('image/heic')).toBe(true);
    expect(isAllowedUploadMime('image/heif')).toBe(true);
    expect(isAllowedUploadMime('image/svg+xml')).toBe(false);
    expect(extensionMatchesMime('jpeg', 'image/jpeg')).toBe(true);
    expect(extensionMatchesMime('png', 'image/jpeg')).toBe(false);
    expect(extensionMatchesMime('heic', 'image/heic')).toBe(true);
    expect(extensionMatchesMime('heif', 'image/heic')).toBe(true);
    expect(extensionMatchesMime('webp', 'image/webp')).toBe(true);
    expect(extensionMatchesMime('heic', 'image/png')).toBe(false);
    expect(fileExtension('photo%20one.JPEG')).toBe('jpeg');
  });

  it('checks signatures and covers all upload surfaces', () => {
    expect(detectedUploadKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image');
    expect(detectedUploadKind(Buffer.from('%PDF-1.7'))).toBe('pdf');
    expect(detectedUploadKind(Buffer.from('FLV\x01'))).toBe('video');
    for (const path of [
      '/posts/media',
      '/profile/avatar',
      '/profile/cover',
      '/stories/media',
      '/ads/id/image',
      '/manual-ads/admin/id/image',
      '/campaigns/id/image',
      '/groups/id/avatar',
      '/groups/id/cover',
      '/organizations/id/logo',
      '/organizations/id/cover',
      '/organizations/id/gallery',
      '/organizations/id/documents',
      '/organizations/id/posts/media',
      '/organizations/id/menu-items/item/image',
      '/admin/badges/id/icon',
      '/events/id/cover',
      '/showcase/items/id/images',
    ]) {
      expect(isUploadPath(`/api/v1${path}`), path).toBe(true);
    }
    expect(isUploadPath('/api/v1/posts')).toBe(false);
    expect(requestPath({ url: '/api/v1/profile/avatar/?source=profile' })).toBe(
      '/api/v1/profile/avatar',
    );
  });

  it.each(['/api/v1/profile/avatar', '/api/v1/profile/avatar/?source=profile'])(
    'audits a forbidden upload with the authenticated user before rejecting it: %s',
    async (url) => {
      const recordInvalidMedia = vi.fn().mockResolvedValue(undefined);
      const interceptor = new UploadSecurityInterceptor({ recordInvalidMedia } as never);
      const request = {
        method: 'POST',
        url,
        body: Buffer.from('<svg/>'),
        auth: { user: { id: '4fd7d225-c2db-402c-8b56-e37f4e93d65d' } },
        header: (name: string) =>
          ({
            'content-type': 'image/svg+xml',
            'x-upload-filename': 'avatar.svg',
            'x-request-id': 'request-1',
          })[name.toLowerCase()],
      };
      const next: CallHandler = { handle: vi.fn(() => of('ok')) };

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
      expect(next.handle).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['image/heic', 'IMG_0001.HEIC', heicBuffer],
    ['image/heif', 'IMG_0001.heif', heicBuffer],
    ['image/webp', 'photo.webp', webpBuffer],
  ])('lets a %s upload through to the handler', async (mimeType, filename, body) => {
    const recordInvalidMedia = vi.fn().mockResolvedValue(undefined);
    const interceptor = new UploadSecurityInterceptor({ recordInvalidMedia } as never);
    const request = {
      method: 'POST',
      url: '/api/v1/posts/media',
      body: body(),
      auth: { user: { id: '4fd7d225-c2db-402c-8b56-e37f4e93d65d' } },
      header: (name: string) =>
        ({
          'content-type': mimeType,
          'x-upload-filename': encodeURIComponent(filename),
        })[name.toLowerCase()],
    };
    const next: CallHandler = { handle: vi.fn(() => of('ok')) };

    await expect(interceptor.intercept(contextFor(request), next)).resolves.toBeDefined();
    expect(recordInvalidMedia).not.toHaveBeenCalled();
    expect(next.handle).toHaveBeenCalled();
  });
});
