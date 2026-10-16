import { createHash } from 'node:crypto';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';

export type SafeOrganizationDocument = {
  buffer: Buffer;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  sha256: string;
  sizeBytes: number;
};

export function validateOrganizationDocument(
  buffer: Buffer,
  claimedMimeType: string,
  maxBytes: number,
): SafeOrganizationDocument {
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error('ORGANIZATION_DOCUMENT_SIZE_INVALID');
  }
  const detected = detectMimeType(buffer);
  if (!detected || detected !== claimedMimeType) {
    throw new Error('ORGANIZATION_DOCUMENT_INVALID_SIGNATURE');
  }
  return {
    buffer,
    mimeType: detected,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    sizeBytes: buffer.length,
  };
}

/** Validate the original upload before producing the private storage representation. */
export async function prepareOrganizationDocument(
  buffer: Buffer,
  claimedMimeType: string,
  maxBytes: number,
): Promise<SafeOrganizationDocument> {
  const original = validateOrganizationDocument(buffer, claimedMimeType, maxBytes);
  if (original.mimeType === 'application/pdf') return original;
  const { webp } = await createOptimizedPlatformImage(original.buffer);
  return {
    buffer: webp,
    mimeType: 'image/webp',
    sha256: createHash('sha256').update(webp).digest('hex'),
    sizeBytes: webp.length,
  };
}

function detectMimeType(buffer: Buffer): SafeOrganizationDocument['mimeType'] | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[buffer.length - 2] === 0xff &&
    buffer[buffer.length - 1] === 0xd9
  ) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  return null;
}
