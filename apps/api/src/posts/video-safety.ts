export type SafeVideo = {
  buffer: Buffer;
  mimeType: 'video/mp4' | 'video/webm';
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
};

export type VideoKind = 'story' | 'post';

export const VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;

/**
 * MP4/WebM imza kontrolü ve süre tespiti.
 * MP4 için `mvhd` kutusundaki timescale/duration okunur; WebM için
 * `Segment/Info/Duration` elemanı taranır. Süre okunamazsa null döner ve
 * çağıran taraf bunu kabul edilebilir sayıp saymamaya karar verir.
 */
export function validateAndCleanVideo(
  input: Buffer,
  _kind: VideoKind,
  limits: { maxSeconds: number; maxBytes: number },
): SafeVideo {
  if (input.length === 0) {
    throw new Error('MEDIA_INVALID_SIGNATURE');
  }
  if (input.length > limits.maxBytes) {
    throw new Error('MEDIA_TOO_LARGE');
  }
  if (isMp4(input)) {
    const duration = mp4DurationSeconds(input);
    assertDuration(duration, limits.maxSeconds);
    return {
      buffer: input,
      mimeType: 'video/mp4',
      durationSeconds: duration,
      width: null,
      height: null,
    };
  }
  if (isWebm(input)) {
    const duration = webmDurationSeconds(input);
    assertDuration(duration, limits.maxSeconds);
    return {
      buffer: input,
      mimeType: 'video/webm',
      durationSeconds: duration,
      width: null,
      height: null,
    };
  }
  throw new Error('MEDIA_UNSUPPORTED_TYPE');
}

function assertDuration(duration: number | null, maxSeconds: number): void {
  if (duration !== null && duration > maxSeconds) {
    throw new Error('MEDIA_DURATION_EXCEEDED');
  }
}

function isMp4(buffer: Buffer): boolean {
  // ISO-BMFF: ilk kutu 'ftyp' olmalı.
  return buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
}

function isWebm(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  );
}

function mp4DurationSeconds(buffer: Buffer): number | null {
  // mvhd kutusunu ara: size(4) + 'mvhd'(4) + version(1) + flags(3)
  const marker = Buffer.from('mvhd');
  const index = buffer.indexOf(marker);
  if (index < 0) return null;
  const version = buffer[index + 4];
  try {
    if (version === 1) {
      const timescale = buffer.readUInt32BE(index + 20);
      const duration = Number(buffer.readBigUInt64BE(index + 24));
      if (!timescale) return null;
      return duration / timescale;
    }
    const timescale = buffer.readUInt32BE(index + 16);
    const duration = buffer.readUInt32BE(index + 20);
    if (!timescale) return null;
    return duration / timescale;
  } catch {
    return null;
  }
}

function webmDurationSeconds(buffer: Buffer): number | null {
  // Segment > Info > Duration (0x4489) elemanını tara.
  const segmentMarker = Buffer.from([0x18, 0x53, 0x80, 0x67]);
  const infoMarker = Buffer.from([0x15, 0x49, 0xa9, 0x66]);
  const durationMarker = Buffer.from([0x44, 0x89]);
  const segmentIndex = buffer.indexOf(segmentMarker);
  if (segmentIndex < 0) return null;
  const infoIndex = buffer.indexOf(infoMarker, segmentIndex);
  if (infoIndex < 0) return null;
  const durationIndex = buffer.indexOf(durationMarker, infoIndex);
  if (durationIndex < 0) return null;
  const size = readVint(buffer, durationIndex + 2);
  if (size === null) return null;
  const start = durationIndex + 2 + vintLength(buffer, durationIndex + 2);
  const raw = readUnsigned(buffer, start, size);
  if (raw === null) return null;
  // WebM Duration milisaniye cinsinden float saklanır (nanoseconds/1e6).
  return raw / 1_000_000;
}

function vintLength(buffer: Buffer, offset: number): number {
  const first = buffer[offset] ?? 0;
  if (first === 0) return 1;
  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  return length;
}

function readVint(buffer: Buffer, offset: number): number | null {
  const length = vintLength(buffer, offset);
  if (length > 8) return null;
  const first = buffer[offset] ?? 0;
  const mask = 0x80 >> (length - 1);
  let value = first & (mask - 1);
  for (let index = 1; index < length; index += 1) {
    value = value * 256 + (buffer[offset + index] ?? 0);
  }
  return value;
}

function readUnsigned(buffer: Buffer, offset: number, size: number): number | null {
  if (size <= 0 || size > 8) return null;
  let value = 0;
  for (let index = 0; index < size; index += 1) {
    value = value * 256 + (buffer[offset + index] ?? 0);
  }
  return value;
}
