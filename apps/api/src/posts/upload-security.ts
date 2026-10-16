export const ALLOWED_UPLOAD_EXTENSIONS = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'mp4',
  'm4a',
  'mov',
  'flv',
] as const;

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'video/mp4',
  'video/quicktime',
  'video/x-flv',
  'application/x-flv',
  'audio/mp4',
  'audio/x-m4a',
] as const;

const uploadPaths = [
  /^\/api\/v1\/posts\/media$/,
  /^\/api\/v1\/profile\/(avatar|cover)$/,
  /^\/api\/v1\/stories\/media$/,
  /^\/api\/v1\/ads\/[^/]+\/image$/,
  /^\/api\/v1\/manual-ads\/admin\/[^/]+\/image$/,
  /^\/api\/v1\/campaigns\/[^/]+\/image$/,
  /^\/api\/v1\/groups\/[^/]+\/(avatar|cover)$/,
  /^\/api\/v1\/organizations\/[^/]+\/(logo|cover|gallery|documents)$/,
  /^\/api\/v1\/organizations\/[^/]+\/posts\/media$/,
  /^\/api\/v1\/organizations\/[^/]+\/menu-items\/[^/]+\/image$/,
  /^\/api\/v1\/admin\/badges\/[^/]+\/icon$/,
  /^\/api\/v1\/events\/[^/]+\/cover$/,
  /^\/api\/v1\/showcase\/items\/[^/]+\/images$/,
];

export type UploadKind = 'image' | 'pdf' | 'video' | 'audio';

export function requestPath(req: { url?: string | undefined }): string {
  return ((req.url ?? '').split('?')[0] ?? '').replace(/\/+$/, '');
}

export function isUploadPath(path: string): boolean {
  return uploadPaths.some((pattern) => pattern.test(path));
}

export function isOrganizationDocumentPath(path: string): boolean {
  return /^\/api\/v1\/organizations\/[^/]+\/documents$/.test(path);
}

export function normalizedMimeType(value: string | undefined): string | null {
  if (!value) return null;
  return value.split(';')[0]?.trim().toLowerCase() || null;
}

export function isAllowedUploadMime(value: string | undefined): boolean {
  const mimeType = normalizedMimeType(value);
  return ALLOWED_UPLOAD_MIME_TYPES.some((allowed) => allowed === mimeType);
}

export function fileExtension(filename: string | undefined): string | null {
  if (!filename) return null;
  const decoded = safeDecode(filename).trim().toLowerCase();
  const dot = decoded.lastIndexOf('.');
  return dot >= 0 ? decoded.slice(dot + 1) : null;
}

export function isAllowedUploadExtension(extension: string | null): boolean {
  return ALLOWED_UPLOAD_EXTENSIONS.some((allowed) => allowed === extension);
}

export function extensionMatchesMime(extension: string, mimeType: string): boolean {
  const allowed: Record<string, readonly string[]> = {
    pdf: ['application/pdf'],
    jpg: ['image/jpeg'],
    jpeg: ['image/jpeg'],
    png: ['image/png'],
    mp4: ['video/mp4'],
    mov: ['video/quicktime'],
    flv: ['video/x-flv', 'application/x-flv'],
    m4a: ['audio/mp4', 'audio/x-m4a'],
  };
  return allowed[extension]?.includes(mimeType) ?? false;
}

export function detectedUploadKind(buffer: Buffer): UploadKind | null {
  if (isJpeg(buffer) || isPng(buffer)) return 'image';
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'pdf';
  if (buffer.length >= 3 && buffer.subarray(0, 3).toString('ascii') === 'FLV') return 'video';
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return isM4aBrand(buffer.subarray(8, 12).toString('ascii')) ? 'audio' : 'video';
  }
  return null;
}

export function kindForMime(mimeType: string): UploadKind | null {
  if (mimeType === 'image/jpeg' || mimeType === 'image/png') return 'image';
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType === 'audio/mp4' || mimeType === 'audio/x-m4a') return 'audio';
  if (
    mimeType === 'video/mp4' ||
    mimeType === 'video/quicktime' ||
    mimeType === 'video/x-flv' ||
    mimeType === 'application/x-flv'
  ) {
    return 'video';
  }
  return null;
}

function isJpeg(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8;
}

function isPng(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  );
}

function isM4aBrand(brand: string): boolean {
  return ['M4A ', 'M4B ', 'M4P '].includes(brand);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
