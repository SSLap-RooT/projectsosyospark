/**
 * HEIC and HEIF are one container family: an iPhone photo may declare either
 * MIME while the container reports the other, so they compare as equal.
 */
export function sameImageMimeFamily(declared: string, detected: string): boolean {
  const normalize = (value: string) => (value === 'image/heif' ? 'image/heic' : value);
  return normalize(declared) === normalize(detected);
}

export type SafeImage = {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'image/heif';
  width: number | null;
  height: number | null;
};

export function validateAndCleanImage(input: Buffer): SafeImage {
  if (input.length < 12) {
    throw new Error('MEDIA_INVALID_SIGNATURE');
  }
  if (isJpeg(input)) {
    const dimensions = jpegDimensions(input);
    return { buffer: stripJpegMetadata(input), mimeType: 'image/jpeg', ...dimensions };
  }
  if (isPng(input)) {
    const dimensions = pngDimensions(input);
    return { buffer: stripPngMetadata(input), mimeType: 'image/png', ...dimensions };
  }
  if (isWebp(input)) {
    const dimensions = webpDimensions(input);
    return { buffer: stripWebpMetadata(input), mimeType: 'image/webp', ...dimensions };
  }
  if (isHeif(input)) {
    // HEIC stays in its container here; sharp decodes it and the caller re-encodes
    // to WebP, so container metadata never reaches storage.
    return { buffer: input, mimeType: 'image/heic', width: null, height: null };
  }
  throw new Error('MEDIA_UNSUPPORTED_TYPE');
}

function isJpeg(buffer: Buffer): boolean {
  return (
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[buffer.length - 2] === 0xff &&
    buffer[buffer.length - 1] === 0xd9
  );
}

function isPng(buffer: Buffer): boolean {
  return buffer
    .subarray(0, 8)
    .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

function isWebp(buffer: Buffer): boolean {
  return (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function isHeif(buffer: Buffer): boolean {
  if (buffer.length < 12 || buffer.subarray(4, 8).toString('ascii') !== 'ftyp') return false;
  const brands = new Set<string>([buffer.subarray(8, 12).toString('ascii')]);
  for (let offset = 16; offset + 4 <= buffer.length && offset <= 64; offset += 4) {
    brands.add(buffer.subarray(offset, offset + 4).toString('ascii'));
  }
  return ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1'].some(
    (brand) => brands.has(brand),
  );
}

function jpegDimensions(buffer: Buffer): { width: number | null; height: number | null } {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      break;
    }
    const marker = buffer[offset + 1] ?? 0;
    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > buffer.length) {
      break;
    }
    if (
      [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(
        marker,
      )
    ) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  return { width: null, height: null };
}

function stripJpegMetadata(buffer: Buffer): Buffer {
  const chunks: Buffer[] = [buffer.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      chunks.push(buffer.subarray(offset));
      break;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xda) {
      chunks.push(buffer.subarray(offset));
      break;
    }
    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > buffer.length) {
      chunks.push(buffer.subarray(offset));
      break;
    }
    const shouldDrop = marker === 0xe1 || marker === 0xed;
    if (!shouldDrop) {
      chunks.push(buffer.subarray(offset, offset + 2 + length));
    }
    offset += 2 + length;
  }
  return Buffer.concat(chunks);
}

function pngDimensions(buffer: Buffer): { width: number | null; height: number | null } {
  if (buffer.length < 24 || buffer.subarray(12, 16).toString('ascii') !== 'IHDR') {
    return { width: null, height: null };
  }
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function stripPngMetadata(buffer: Buffer): Buffer {
  const chunks: Buffer[] = [buffer.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const end = offset + 12 + length;
    if (end > buffer.length) {
      break;
    }
    const critical = /^[A-Z]{4}$/.test(type);
    if (critical || type === 'tRNS') {
      chunks.push(buffer.subarray(offset, end));
    }
    if (type === 'IEND') {
      break;
    }
    offset = end;
  }
  return Buffer.concat(chunks);
}

function webpDimensions(buffer: Buffer): { width: number | null; height: number | null } {
  const chunk = buffer.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8 ' && buffer.length >= 30) {
    return {
      width: buffer.readUInt16LE(26) & 0x3fff,
      height: buffer.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === 'VP8L' && buffer.length >= 25) {
    const b0 = buffer[21] ?? 0;
    const b1 = buffer[22] ?? 0;
    const b2 = buffer[23] ?? 0;
    const b3 = buffer[24] ?? 0;
    return {
      width: 1 + (((b1 & 0x3f) << 8) | b0),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    };
  }
  if (chunk === 'VP8X' && buffer.length >= 30) {
    return {
      width: 1 + buffer.readUIntLE(24, 3),
      height: 1 + buffer.readUIntLE(27, 3),
    };
  }
  return { width: null, height: null };
}

function stripWebpMetadata(buffer: Buffer): Buffer {
  const chunks: Buffer[] = [buffer.subarray(0, 12)];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const type = buffer.subarray(offset, offset + 4).toString('ascii');
    const size = buffer.readUInt32LE(offset + 4);
    const padded = size + (size % 2);
    const end = offset + 8 + padded;
    if (end > buffer.length) {
      break;
    }
    if (type !== 'EXIF' && type !== 'XMP ') {
      chunks.push(buffer.subarray(offset, end));
    }
    offset = end;
  }
  const body = Buffer.concat(chunks.slice(1));
  const header = Buffer.from(chunks[0] ?? Buffer.alloc(12));
  header.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([header, body]);
}
