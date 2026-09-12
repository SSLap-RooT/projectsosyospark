import { describe, expect, it } from 'vitest';
import { validateAndCleanImage } from './image-safety.js';

describe('image safety', () => {
  it('accepts PNG signature and strips ancillary text chunks', () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
      chunk('tEXt', Buffer.from('GPS=secret')),
      chunk('IEND', Buffer.alloc(0)),
    ]);

    const cleaned = validateAndCleanImage(png);

    expect(cleaned.mimeType).toBe('image/png');
    expect(cleaned.width).toBe(1);
    expect(cleaned.height).toBe(1);
    expect(cleaned.buffer.toString('latin1')).not.toContain('GPS=secret');
  });

  it('rejects unsupported media', () => {
    expect(() => validateAndCleanImage(Buffer.from('not an image'))).toThrow(
      'MEDIA_UNSUPPORTED_TYPE',
    );
  });
});

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  return Buffer.concat([length, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
}
