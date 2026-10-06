import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { createMenuItemImage, MENU_IMAGE_MAX_BYTES } from './menu-item-image.js';

describe('menu product images', () => {
  it('stores a resized WebP without enlarging small images', async () => {
    for (const [width, height, expectedWidth, expectedHeight] of [
      [1920, 1200, 960, 600],
      [120, 80, 120, 80],
    ]) {
      const source = await sharp({
        create: { width: width!, height: height!, channels: 3, background: '#2368ba' },
      })
        .png()
        .toBuffer();
      const result = await createMenuItemImage(source, 'image/png');
      const metadata = await sharp(result).metadata();
      expect(metadata.format).toBe('webp');
      expect(metadata.width).toBe(expectedWidth);
      expect(metadata.height).toBe(expectedHeight);
      expect(metadata.exif).toBeUndefined();
    }
  });

  it('rejects invalid, empty, oversized and falsely declared uploads', async () => {
    const png = await sharp({
      create: { width: 40, height: 30, channels: 3, background: '#2368ba' },
    })
      .png()
      .toBuffer();
    await expect(createMenuItemImage(png, 'image/jpeg')).rejects.toThrow(
      'ORGANIZATION_IMAGE_CONTENT_TYPE_MISMATCH',
    );
    await expect(createMenuItemImage(Buffer.from('invalid'), 'image/png')).rejects.toThrow(
      'ORGANIZATION_IMAGE_INVALID',
    );
    await expect(createMenuItemImage(Buffer.alloc(0), 'image/png')).rejects.toThrow(
      'ORGANIZATION_IMAGE_EMPTY',
    );
    await expect(
      createMenuItemImage(Buffer.alloc(MENU_IMAGE_MAX_BYTES + 1), 'image/png'),
    ).rejects.toThrow('ORGANIZATION_IMAGE_TOO_LARGE');
  });
});
