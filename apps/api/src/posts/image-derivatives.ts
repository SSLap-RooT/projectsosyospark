import { CAMPAIGN_UPLOAD_MAX_BYTES } from '@sosyospark/contracts';
import sharp, { type Sharp } from 'sharp';
import { validateAndCleanImage, type SafeImage } from './image-safety.js';

export const AD_BANNER_DESKTOP = { width: 640, height: 360 } as const;
export const AD_BANNER_MOBILE = { width: 1080, height: 608 } as const;
export const AD_BANNER_MIN_WIDTH = 320;
export const AD_BANNER_MIN_HEIGHT = 180;
export const AD_BANNER_MAX_EDGE = 8192;
export const AD_BANNER_MAX_PIXELS = 40_000_000;
export const AD_BANNER_WEBP_QUALITY = 82;

export type AdBannerVariant = 'desktop' | 'mobile';

export type AdBannerDerivatives = {
  source: SafeImage;
  desktop: Buffer;
  mobile: Buffer;
};

export function assertAdBannerDimensions(width: number | null, height: number | null): void {
  if (!width || !height || width < 1 || height < 1) {
    throw new Error('AD_IMAGE_CORRUPT');
  }
  if (
    width > AD_BANNER_MAX_EDGE ||
    height > AD_BANNER_MAX_EDGE ||
    width * height > AD_BANNER_MAX_PIXELS
  ) {
    throw new Error('AD_IMAGE_TOO_LARGE');
  }
  if (width < AD_BANNER_MIN_WIDTH || height < AD_BANNER_MIN_HEIGHT) {
    throw new Error('AD_IMAGE_TOO_SMALL');
  }
}

export async function createAdBannerDerivatives(input: Buffer): Promise<AdBannerDerivatives> {
  const source = validateAndCleanImage(input);
  assertAdBannerDimensions(source.width, source.height);

  try {
    const pipeline = sharp(input, { failOn: 'error', sequentialRead: true }).rotate();
    const metadata = await pipeline.metadata();
    assertAdBannerDimensions(metadata.width ?? null, metadata.height ?? null);

    const [desktop, mobile] = await Promise.all([
      renderBannerVariant(pipeline.clone(), AD_BANNER_DESKTOP.width, AD_BANNER_DESKTOP.height),
      renderBannerVariant(pipeline.clone(), AD_BANNER_MOBILE.width, AD_BANNER_MOBILE.height),
    ]);

    return { source, desktop, mobile };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('AD_IMAGE_')) {
      throw error;
    }
    throw new Error('AD_IMAGE_CORRUPT');
  }
}

async function renderBannerVariant(
  pipeline: Sharp,
  width: number,
  height: number,
): Promise<Buffer> {
  const buffer = await pipeline
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .webp({ quality: AD_BANNER_WEBP_QUALITY, effort: 4 })
    .toBuffer();
  const check = validateAndCleanImage(buffer);
  if (check.mimeType !== 'image/webp') {
    throw new Error('AD_IMAGE_CORRUPT');
  }
  return buffer;
}

export const CAMPAIGN_COVER_MAX_EDGE = 1920;
export const CAMPAIGN_COVER_MIN_WIDTH = 400;
export const CAMPAIGN_COVER_MIN_HEIGHT = 240;
export const CAMPAIGN_COVER_MAX_PIXELS = 40_000_000;
export const CAMPAIGN_COVER_WEBP_QUALITY = 82;
export const CAMPAIGN_IMAGE_MAX_BYTES = CAMPAIGN_UPLOAD_MAX_BYTES;

export type CampaignCoverImage = {
  source: SafeImage;
  webp: Buffer;
};

export function assertCampaignCoverDimensions(width: number | null, height: number | null): void {
  if (!width || !height || width < 1 || height < 1) {
    throw new Error('CAMPAIGN_IMAGE_CORRUPT');
  }
  if (
    width > CAMPAIGN_COVER_MAX_EDGE * 4 ||
    height > CAMPAIGN_COVER_MAX_EDGE * 4 ||
    width * height > CAMPAIGN_COVER_MAX_PIXELS
  ) {
    throw new Error('CAMPAIGN_IMAGE_TOO_LARGE');
  }
  if (width < CAMPAIGN_COVER_MIN_WIDTH || height < CAMPAIGN_COVER_MIN_HEIGHT) {
    throw new Error('CAMPAIGN_IMAGE_TOO_SMALL');
  }
}

export async function createCampaignCoverImage(input: Buffer): Promise<CampaignCoverImage> {
  const source = validateAndCleanImage(input);
  assertCampaignCoverDimensions(source.width, source.height);

  try {
    const pipeline = sharp(input, { failOn: 'error', sequentialRead: true }).rotate();
    const metadata = await pipeline.metadata();
    assertCampaignCoverDimensions(metadata.width ?? null, metadata.height ?? null);
    const webp = await pipeline
      .clone()
      .resize(CAMPAIGN_COVER_MAX_EDGE, CAMPAIGN_COVER_MAX_EDGE, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: CAMPAIGN_COVER_WEBP_QUALITY, effort: 2 })
      .toBuffer();
    const check = validateAndCleanImage(webp);
    if (check.mimeType !== 'image/webp') {
      throw new Error('CAMPAIGN_IMAGE_CORRUPT');
    }
    return { source, webp };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CAMPAIGN_IMAGE_')) {
      throw error;
    }
    if (error instanceof Error && error.message.startsWith('MEDIA_')) {
      throw error;
    }
    throw new Error('CAMPAIGN_IMAGE_CORRUPT');
  }
}
