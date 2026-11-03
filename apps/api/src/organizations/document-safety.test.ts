import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { prepareOrganizationDocument, validateOrganizationDocument } from './document-safety.js';

// Both cases re-encode a 2400x1200 source through sharp. That is well under a
// second alone, but the full parallel run keeps every core busy and the default
// 5s budget is not enough for the libvips work plus module load.
const IMAGE_TIMEOUT_MS = 30_000;

describe('organization document safety', () => {
  it.each(['png', 'jpeg'] as const)(
    'stores %s documents as bounded WebP with matching hash and size',
    async (format) => {
      const source = await sharp({
        create: { width: 2400, height: 1200, channels: 3, background: '#eeeeee' },
      })
        [format]()
        .toBuffer();
      const safe = await prepareOrganizationDocument(source, `image/${format}`, source.length);
      expect(safe.mimeType).toBe('image/webp');
      expect(safe.sizeBytes).toBe(safe.buffer.length);
      expect(safe.sha256).toBe(createHash('sha256').update(safe.buffer).digest('hex'));
      expect(safe.sizeBytes).toBeLessThan(source.length);
      const metadata = await sharp(safe.buffer).metadata();
      expect(metadata.format).toBe('webp');
      expect(metadata.width).toBe(2048);
      expect(metadata.height).toBe(1024);
    },
    IMAGE_TIMEOUT_MS,
  );

  it(
    'preserves PDF bytes and refuses corrupt or disallowed images before storage',
    async () => {
      const pdf = Buffer.from('%PDF-1.7\nbody');
      const safe = await prepareOrganizationDocument(pdf, 'application/pdf', 1024);
      expect(safe.buffer).toBe(pdf);
      expect(safe.mimeType).toBe('application/pdf');
      await expect(
        prepareOrganizationDocument(Buffer.from([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg', 1024),
      ).rejects.toThrow();
      const webp = await sharp({
        create: { width: 4, height: 4, channels: 3, background: '#eeeeee' },
      })
        .webp()
        .toBuffer();
      await expect(prepareOrganizationDocument(webp, 'image/webp', 1024)).rejects.toThrow(
        'ORGANIZATION_DOCUMENT_INVALID_SIGNATURE',
      );
    },
    IMAGE_TIMEOUT_MS,
  );

  it('accepts PDF/JPEG/PNG signatures with matching MIME', () => {
    const pdf = Buffer.from('%PDF-1.7\nbody', 'ascii');
    const jpeg = Buffer.from([0xff, 0xd8, 0x00, 0x01, 0xff, 0xd9]);
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('png-body', 'ascii'),
    ]);

    expect(validateOrganizationDocument(pdf, 'application/pdf', 1024).mimeType).toBe(
      'application/pdf',
    );
    expect(validateOrganizationDocument(jpeg, 'image/jpeg', 1024).mimeType).toBe('image/jpeg');
    expect(validateOrganizationDocument(png, 'image/png', 1024).mimeType).toBe('image/png');
  });

  it('rejects MIME/signature mismatch, SVG/HTML and oversize payloads', () => {
    const svg = Buffer.from('<svg><script>alert(1)</script></svg>', 'utf8');
    const html = Buffer.from('<!doctype html><script>alert(1)</script>', 'utf8');
    const pdf = Buffer.from('%PDF-1.7\nbody', 'ascii');

    expect(() => validateOrganizationDocument(pdf, 'image/png', 1024)).toThrow(
      'ORGANIZATION_DOCUMENT_INVALID_SIGNATURE',
    );
    expect(() => validateOrganizationDocument(svg, 'image/svg+xml', 1024)).toThrow(
      'ORGANIZATION_DOCUMENT_INVALID_SIGNATURE',
    );
    expect(() => validateOrganizationDocument(html, 'text/html', 1024)).toThrow(
      'ORGANIZATION_DOCUMENT_INVALID_SIGNATURE',
    );
    expect(() => validateOrganizationDocument(pdf, 'application/pdf', 4)).toThrow(
      'ORGANIZATION_DOCUMENT_SIZE_INVALID',
    );
  });
});
