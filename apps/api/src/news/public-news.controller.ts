import { Controller, Get, Header, Inject, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import {
  publicNewsArticleSchema,
  publicNewsListSchema,
  publicNewsQuerySchema,
  publicNewsSlugSchema,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PublicNewsService } from './public-news.service.js';

@Controller('public/news')
export class PublicNewsController {
  constructor(@Inject(PublicNewsService) private readonly news: PublicNewsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Query(new ZodValidationPipe(publicNewsQuerySchema)) query: unknown) {
    return publicNewsListSchema.parse(await this.news.list(publicNewsQuerySchema.parse(query)));
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async article(@Param('slug', new ZodValidationPipe(publicNewsSlugSchema)) slug: string) {
    return publicNewsArticleSchema.parse(await this.news.article(slug));
  }

  @Get(':newsId/media/:mediaId')
  @Header('Cache-Control', 'no-store')
  async media(
    @Param('newsId', ParseUUIDPipe) newsId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.news.media(newsId, mediaId);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }
}
