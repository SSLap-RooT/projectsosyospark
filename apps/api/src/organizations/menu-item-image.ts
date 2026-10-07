import { MENU_UPLOAD_MAX_BYTES } from '@sosyospark/contracts';
import sharp from 'sharp';
import { validateAndCleanImage } from '../posts/image-safety.js';

export const MENU_IMAGE_MAX_BYTES = MENU_UPLOAD_MAX_BYTES;
export const MENU_IMAGE_MAX_EDGE = 960;

export async function createMenuItemImage(input: Buffer, declaredType: string | undefined) {
  if (!input.length) throw new Error('ORGANIZATION_IMAGE_EMPTY');
  if (input.length > MENU_IMAGE_MAX_BYTES) throw new Error('ORGANIZATION_IMAGE_TOO_LARGE');
  try {
    const source = validateAndCleanImage(input);
    if (source.mimeType !== declaredType?.split(';')[0]?.trim().toLowerCase()) {
      throw new Error('ORGANIZATION_IMAGE_CONTENT_TYPE_MISMATCH');
    }
    return await sharp(input, { failOn: 'error', limitInputPixels: 40_000_000 })
      .rotate()
      .resize(MENU_IMAGE_MAX_EDGE, MENU_IMAGE_MAX_EDGE, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84, effort: 4 })
      .toBuffer();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('ORGANIZATION_IMAGE_')) throw error;
    throw new Error('ORGANIZATION_IMAGE_INVALID');
  }
}
