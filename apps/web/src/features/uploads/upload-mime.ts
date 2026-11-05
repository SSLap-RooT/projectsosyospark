/**
 * Many Android galleries hand the file over with an empty `Content-Type`, and
 * some report `image/jpg`, which no server allowlist carries. Sending a MIME
 * the browser refuses to name used to get the whole upload rejected, so the
 * type is recovered from the filename and the file's magic bytes before upload.
 */
export const UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
  'video/x-flv',
  'application/pdf',
  'audio/mp4',
] as const;

const EXTENSION_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  flv: 'video/x-flv',
  m4a: 'audio/mp4',
  pdf: 'application/pdf',
};

function normalizeMime(value: string): string {
  // `image/jpg` is what some Android galleries report for a JPEG.
  return value.trim().toLowerCase() === 'image/jpg' ? 'image/jpeg' : value.trim().toLowerCase();
}

function extensionOf(filename: string): string | null {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return null;
  return filename.slice(dot + 1).toLowerCase();
}

function sniffMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    return ['heic', 'heix', 'hevc', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1'].includes(brand)
      ? 'image/heic'
      : 'video/mp4';
  }
  if (ascii(0, 3) === 'FLV') return 'video/x-flv';
  if (ascii(0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

/**
 * Resolves a usable MIME for an upload. Preference order: the browser's own
 * value when the server will accept it, then the filename, then magic bytes.
 */
export function resolveUploadMime(file: File, bytes: Uint8Array): string | null {
  const declared = file.type ? normalizeMime(file.type) : null;
  if (declared && (UPLOAD_MIME_TYPES as readonly string[]).includes(declared)) return declared;

  const byExtension = extensionOf(file.name);
  if (byExtension) {
    const mapped = EXTENSION_MIME[byExtension];
    if (mapped) return mapped;
  }

  return sniffMime(bytes);
}

/**
 * Byte'ları okumadan video/görsel ayrımı. Önizleme gibi senkron kararlar için:
 * `file.type` boş gelen Android dosyalarında uzantıya düşer.
 */
export function isVideoFile(file: File): boolean {
  const declared = file.type ? normalizeMime(file.type) : '';
  if (declared) return declared.startsWith('video/');
  const byExtension = extensionOf(file.name);
  return byExtension === 'mp4' || byExtension === 'mov' || byExtension === 'flv';
}
