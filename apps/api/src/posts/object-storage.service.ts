import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Inject, Injectable, StreamableFile } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { API_ENV } from '../tokens.js';
import { createOptimizedPlatformImage } from './image-derivatives.js';
import { LegacyImageDeliveryCache, legacyImageOptions } from './legacy-image-delivery.js';

@Injectable()
export class ObjectStorageService {
  private readonly client: S3Client;
  private readonly legacyImages = new LegacyImageDeliveryCache();

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {
    this.client = new S3Client({
      endpoint: `${env.MINIO_USE_SSL ? 'https' : 'http'}://${env.MINIO_ENDPOINT}:${env.MINIO_PORT}`,
      region: env.MINIO_REGION,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.MINIO_ACCESS_KEY,
        secretAccessKey: env.MINIO_SECRET_KEY,
      },
    });
  }

  createPostImageKey(userId: string, extension: 'jpg' | 'png' | 'webp' | 'mp4' | 'webm'): string {
    return `posts/${userId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createCoverImageKey(userId: string, extension: 'jpg' | 'png' | 'webp'): string {
    return `covers/${userId}/${randomUUID()}.${extension}`;
  }

  createAvatarImageKey(userId: string, extension: 'jpg' | 'png' | 'webp'): string {
    return `avatars/${userId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createAdImageKey(
    campaignPublicId: string,
    extension: 'jpg' | 'png' | 'webp',
    variant?: 'desktop' | 'mobile',
  ): string {
    const name = variant ? `${randomUUID()}-${variant}` : randomUUID();
    return `ads/${campaignPublicId}/${new Date().toISOString().slice(0, 10)}/${name}.${extension}`;
  }

  createPromoCampaignImageKey(campaignPublicId: string, extension: 'jpg' | 'png' | 'webp'): string {
    return `promo-campaigns/${campaignPublicId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createOrganizationImageKey(
    organizationPublicId: string,
    kind: 'logo' | 'cover',
    extension: 'jpg' | 'png' | 'webp',
  ): string {
    return `organization-images/${organizationPublicId}/${kind}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createGroupImageKey(
    groupPublicId: string,
    kind: 'avatar' | 'cover',
    extension: 'jpg' | 'png' | 'webp',
  ): string {
    return `group-images/${groupPublicId}/${kind}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createStoryImageKey(userId: string, extension: 'jpg' | 'png' | 'webp' | 'mp4' | 'webm'): string {
    return `stories/${userId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createStoryVideoKey(userId: string, extension: 'mp4' | 'webm'): string {
    return `stories/${userId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createPostVideoKey(userId: string, extension: 'mp4' | 'webm'): string {
    return `posts/${userId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createBadgeImageKey(slug: string, extension: 'jpg' | 'png' | 'webp'): string {
    return `badges/${slug}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createOrganizationGalleryKey(
    organizationPublicId: string,
    extension: 'jpg' | 'png' | 'webp',
  ): string {
    return `organization-gallery/${organizationPublicId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createOrganizationMenuItemKey(
    organizationPublicId: string,
    extension: 'jpg' | 'png' | 'webp',
  ): string {
    return `organization-menu/${organizationPublicId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createOrganizationDocumentKey(
    organizationPublicId: string,
    extension: 'pdf' | 'jpg' | 'png' | 'webp',
  ) {
    return `organization-documents/${organizationPublicId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createShowcaseImageKey(userId: string, extension: 'jpg' | 'png' | 'webp'): string {
    return `showcase/${userId}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  createEventCoverImageKey(eventPublicId: string, extension: 'jpg' | 'png' | 'webp'): string {
    return `events/${eventPublicId}/cover/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${extension}`;
  }

  /**
   * Medya nesnesi için herkese açık URL üretir.
   * CDN_BASE_URL tanımlıysa medya doğrudan CDN'den servis edilir; aksi halde
   * API üzerinden stream edilir. CDN sunucu bilgileri geldiğinde tek bir env
   * değişikliğiyle tüm medya CDN'e yönlendirilebilir.
   */
  getPublicUrl(key: string): string {
    if (this.env.CDN_BASE_URL) {
      return `${this.env.CDN_BASE_URL}/${key}`;
    }
    return `/api/v1/media/stream/${key}`;
  }

  async putObject(params: { key: string; body: Buffer; mimeType: string }): Promise<void> {
    this.legacyImages.invalidate(params.key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.env.MINIO_BUCKET,
        Key: params.key,
        Body: params.body,
        ContentType: params.mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    this.legacyImages.invalidate(params.key);
  }

  async deleteObject(key: string): Promise<void> {
    this.legacyImages.invalidate(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.env.MINIO_BUCKET, Key: key }));
    this.legacyImages.invalidate(key);
  }

  async getObject(
    key: string,
    delivery: { original?: boolean } = {},
  ): Promise<{ file: StreamableFile; contentType: string }> {
    const options = delivery.original ? null : legacyImageOptions(key);
    if (options) {
      const derivative = this.legacyImages.getOrCreate(key, async () => {
        const original = await this.getOriginalObject(key);
        const chunks: Buffer[] = [];
        let bytes = 0;
        // Legacy uploads were limited to 5–10 MB. Bound both buffering and decode work.
        for await (const chunk of original.file.getStream()) {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
          bytes += buffer.length;
          if (bytes > 16 * 1024 * 1024) throw new Error('MEDIA_IMAGE_TOO_LARGE');
          chunks.push(buffer);
        }
        return (await createOptimizedPlatformImage(Buffer.concat(chunks), options)).webp;
      });
      if (derivative) {
        return { file: new StreamableFile(await derivative), contentType: 'image/webp' };
      }
    }
    return this.getOriginalObject(key);
  }

  private async getOriginalObject(
    key: string,
  ): Promise<{ file: StreamableFile; contentType: string }> {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.env.MINIO_BUCKET, Key: key }),
    );
    const body = result.Body as Readable | undefined;
    if (!body) {
      throw new Error('MEDIA_OBJECT_EMPTY');
    }
    return {
      file: new StreamableFile(body),
      contentType: result.ContentType ?? 'application/octet-stream',
    };
  }
}
