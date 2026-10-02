import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { BADGE_ICON_MAX_EDGE, createBadgeIconImage } from './badge-icon-image.js';

async function raster(format: 'png' | 'jpeg' | 'webp', width = 256, height = 256): Promise<Buffer> {
  const pipeline = sharp({
    create: { width, height, channels: 4, background: { r: 30, g: 120, b: 200, alpha: 1 } },
  });
  if (format === 'png') return pipeline.png().toBuffer();
  if (format === 'jpeg') return pipeline.jpeg({ quality: 85 }).toBuffer();
  return pipeline.webp({ quality: 80 }).toBuffer();
}

describe('badge icon derivative', () => {
  it.each(['png', 'jpeg', 'webp'] as const)('stores %s input as webp', async (format) => {
    const result = await createBadgeIconImage(await raster(format));
    expect(result.source.mimeType).toBe(`image/${format}`);
    expect((await sharp(result.webp).metadata()).format).toBe('webp');
  });

  it('shrinks oversized icons to the maximum edge and keeps the ratio', async () => {
    const result = await createBadgeIconImage(await raster('png', 1024, 512));
    const metadata = await sharp(result.webp).metadata();
    expect(metadata.width).toBe(BADGE_ICON_MAX_EDGE);
    expect(metadata.height).toBe(BADGE_ICON_MAX_EDGE / 2);
  });

  it('never enlarges a small icon', async () => {
    const result = await createBadgeIconImage(await raster('png', 48, 48));
    const metadata = await sharp(result.webp).metadata();
    expect(metadata.width).toBe(48);
    expect(metadata.height).toBe(48);
  });

  it('rejects unsupported and corrupt payloads', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"></svg>',
    );
    await expect(createBadgeIconImage(svg)).rejects.toThrow('MEDIA_UNSUPPORTED_TYPE');
    await expect(createBadgeIconImage(Buffer.alloc(64))).rejects.toThrow('MEDIA_UNSUPPORTED_TYPE');
  });
});
