import sharp from 'sharp';
import { validateAndCleanImage, type SafeImage } from '../posts/image-safety.js';

/*
 * Rozet ikonları tek biçimde (webp) saklanır.
 *
 * Yönetici jpeg/png/webp yükleyebilir; dosya doğrulanır, en fazla
 * `BADGE_ICON_MAX_EDGE` kenara küçültülür ve webp olarak kodlanır. Böylece
 * depolamada ve listede tek bir biçim dolaşır. Eski png/jpg anahtarları
 * okunmaya devam eder; yalnız yeni yüklemeler dönüştürülür.
 */

export const BADGE_ICON_MAX_EDGE = 512;
export const BADGE_ICON_WEBP_QUALITY = 88;

export type BadgeIconImage = {
  source: SafeImage;
  webp: Buffer;
};

export function assertBadgeIconDimensions(width: number | null, height: number | null): void {
  if (!width || !height || width < 1 || height < 1) {
    throw new Error('BADGE_ICON_CORRUPT');
  }
}

export async function createBadgeIconImage(input: Buffer): Promise<BadgeIconImage> {
  const source = validateAndCleanImage(input);
  assertBadgeIconDimensions(source.width, source.height);

  try {
    const pipeline = sharp(input, { failOn: 'error', sequentialRead: true }).rotate();
    const metadata = await pipeline.metadata();
    assertBadgeIconDimensions(metadata.width ?? null, metadata.height ?? null);

    const webp = await pipeline
      .clone()
      .resize(BADGE_ICON_MAX_EDGE, BADGE_ICON_MAX_EDGE, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: BADGE_ICON_WEBP_QUALITY, effort: 4 })
      .toBuffer();

    const check = validateAndCleanImage(webp);
    if (check.mimeType !== 'image/webp') {
      throw new Error('BADGE_ICON_CORRUPT');
    }
    return { source, webp };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('BADGE_ICON_')) {
      throw error;
    }
    throw new Error('BADGE_ICON_CORRUPT');
  }
}
