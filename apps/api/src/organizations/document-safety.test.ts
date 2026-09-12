import { describe, expect, it } from 'vitest';
import { validateOrganizationDocument } from './document-safety.js';

describe('organization document safety', () => {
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
