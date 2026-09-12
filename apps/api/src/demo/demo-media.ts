import { deflateSync } from 'node:zlib';

export type Rgb = readonly [number, number, number];

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([length, typeBuf, data, crc]);
}

export function createSolidPng(width: number, height: number, rgb: Rgb): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const i = row + 1 + x * 3;
      const stripe = Math.floor(x / 18) % 2 === 0;
      raw[i] = stripe ? rgb[0] : Math.min(255, rgb[0] + 18);
      raw[i + 1] = stripe ? rgb[1] : Math.min(255, rgb[1] + 18);
      raw[i + 2] = stripe ? rgb[2] : Math.min(255, rgb[2] + 18);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export const DEMO_AVATAR = createSolidPng(256, 256, [47, 107, 168]);
export const DEMO_COVER = createSolidPng(1200, 420, [36, 84, 138]);
export const DEMO_POST_IMAGE = createSolidPng(960, 640, [72, 132, 96]);
export const DEMO_STORY_IMAGE = createSolidPng(720, 1280, [168, 92, 48]);
export const DEMO_AD_IMAGE = createSolidPng(1280, 720, [196, 122, 42]);
export const DEMO_LOGO = createSolidPng(320, 320, [52, 120, 88]);
export const DEMO_BUSINESS_COVER = createSolidPng(1200, 420, [46, 92, 64]);
export const DEMO_INSTITUTION_LOGO = createSolidPng(320, 320, [92, 48, 72]);
export const DEMO_INSTITUTION_COVER = createSolidPng(1200, 420, [58, 72, 108]);
export const DEMO_GALLERY = [
  createSolidPng(960, 640, [168, 112, 64]),
  createSolidPng(960, 640, [72, 124, 96]),
  createSolidPng(960, 640, [196, 156, 112]),
] as const;
export const DEMO_PDF = Buffer.from('%PDF-1.7\nSosyoSpark development demo document\n');
