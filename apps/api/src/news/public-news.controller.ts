import { Controller, Get, Header, Inject, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import {
  publicNewsArticleSchema,
  publicNewsListSchema,
  publicNewsQuerySchema,
  publicNewsSitemapEntriesSchema,
  publicNewsSitemapIndexSchema,
  publicNewsSitemapMonthSchema,
  publicNewsSitemapPageSchema,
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

  @Get('sitemap-index')
  @Header('Cache-Control', 'no-store')
  async sitemapIndex() {
    return publicNewsSitemapIndexSchema.parse(await this.news.sitemapIndex());
  }

  @Get('sitemap-recent')
  @Header('Cache-Control', 'no-store')
  async recentSitemap() {
    return publicNewsSitemapEntriesSchema.parse(await this.news.sitemapEntries());
  }

  @Get('sitemap/:month/:page')
  @Header('Cache-Control', 'no-store')
  async monthSitemap(
    @Param('month', new ZodValidationPipe(publicNewsSitemapMonthSchema)) month: string,
    @Param('page', new ZodValidationPipe(publicNewsSitemapPageSchema)) page: number,
  ) {
    return publicNewsSitemapEntriesSchema.parse(await this.news.sitemapEntries({ month, page }));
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
