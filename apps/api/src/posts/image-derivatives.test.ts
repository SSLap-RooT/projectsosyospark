import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  AD_BANNER_DESKTOP,
  AD_BANNER_MOBILE,
  CAMPAIGN_COVER_MAX_EDGE,
  createAdBannerDerivatives,
  createCampaignCoverImage,
} from './image-derivatives.js';

async function raster(format: 'png' | 'jpeg' | 'webp', width = 800, height = 450): Promise<Buffer> {
  const pipeline = sharp({
    create: { width, height, channels: 3, background: { r: 40, g: 90, b: 160 } },
  });
  if (format === 'png') return pipeline.png().toBuffer();
  if (format === 'jpeg') return pipeline.jpeg({ quality: 85 }).toBuffer();
  return pipeline.webp({ quality: 80 }).toBuffer();
}

describe('ad banner derivatives', () => {
  it('converts PNG to desktop and mobile WebP 16:9 variants', async () => {
    const result = await createAdBannerDerivatives(await raster('png'));
    expect(result.source.mimeType).toBe('image/png');
    const desktop = await sharp(result.desktop).metadata();
    const mobile = await sharp(result.mobile).metadata();
    expect(desktop.format).toBe('webp');
    expect(mobile.format).toBe('webp');
    expect(desktop.width).toBe(AD_BANNER_DESKTOP.width);
    expect(desktop.height).toBe(AD_BANNER_DESKTOP.height);
    expect(mobile.width).toBe(AD_BANNER_MOBILE.width);
    expect(mobile.height).toBe(AD_BANNER_MOBILE.height);
  });

  it('converts JPEG and WebP sources to optimized WebP derivatives', async () => {
    for (const format of ['jpeg', 'webp'] as const) {
      const result = await createAdBannerDerivatives(await raster(format));
      expect((await sharp(result.desktop).metadata()).format).toBe('webp');
      expect((await sharp(result.mobile).metadata()).format).toBe('webp');
    }
  }, 30_000);

  it('rejects SVG, tiny, and corrupt payloads', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"></svg>',
    );
    await expect(createAdBannerDerivatives(svg)).rejects.toThrow('MEDIA_UNSUPPORTED_TYPE');
    await expect(createAdBannerDerivatives(await raster('png', 64, 36))).rejects.toThrow(
      'AD_IMAGE_TOO_SMALL',
    );
    await expect(createAdBannerDerivatives(Buffer.from('not-an-image'))).rejects.toThrow(
      'MEDIA_UNSUPPORTED_TYPE',
    );
  }, 30_000);
});

describe('campaign cover images', () => {
  it('converts JPEG, PNG and WebP sources to a single WebP file', async () => {
    for (const format of ['png', 'jpeg', 'webp'] as const) {
      const result = await createCampaignCoverImage(await raster(format, 800, 500));
      expect(result.source.mimeType).toBe(`image/${format === 'jpeg' ? 'jpeg' : format}`);
      const meta = await sharp(result.webp).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBeLessThanOrEqual(CAMPAIGN_COVER_MAX_EDGE);
      expect(meta.height).toBeLessThanOrEqual(CAMPAIGN_COVER_MAX_EDGE);
    }
  }, 30_000);

  it('rejects SVG, tiny, and corrupt payloads', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"></svg>',
    );
    await expect(createCampaignCoverImage(svg)).rejects.toThrow('MEDIA_UNSUPPORTED_TYPE');
    await expect(createCampaignCoverImage(await raster('png', 80, 50))).rejects.toThrow(
      'CAMPAIGN_IMAGE_TOO_SMALL',
    );
    await expect(createCampaignCoverImage(Buffer.from('not-an-image'))).rejects.toThrow(
      'MEDIA_UNSUPPORTED_TYPE',
    );
  }, 30_000);
});
