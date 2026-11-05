import { Controller, Get, Inject, Res } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { uploadPolicyResponseSchema } from '@sosyospark/contracts';
import type { Response } from 'express';
import { API_ENV } from '../tokens.js';

@Controller('uploads')
export class UploadPolicyController {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  @Get('policy')
  policy(@Res({ passthrough: true }) response: Response) {
    response.setHeader('Cache-Control', 'no-store');
    return uploadPolicyResponseSchema.parse({
      imageMaxBytes: this.env.POST_MEDIA_MAX_BYTES,
      // The smallest of the two video surfaces, so the client can apply one cap.
      videoMaxBytes: Math.min(this.env.POST_VIDEO_MAX_BYTES, this.env.STORY_VIDEO_MAX_BYTES),
      documentMaxBytes: this.env.ORGANIZATION_DOCUMENT_MAX_BYTES,
    });
  }
}
