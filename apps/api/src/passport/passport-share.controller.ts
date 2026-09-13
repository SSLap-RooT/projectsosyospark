import { Controller, Get, Header, Inject, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PassportShareService } from './passport-share.service.js';

@Controller('passport/share')
export class PassportShareController {
  constructor(@Inject(PassportShareService) private readonly sharing: PassportShareService) {}

  @Get(':shareId')
  @Header('Cache-Control', 'no-store')
  @Header('X-Robots-Tag', 'noindex, nofollow, noarchive')
  @Header('Referrer-Policy', 'no-referrer')
  get(@Param('shareId') shareId: string) {
    return this.sharing.get(shareId);
  }

  @Get(':shareId/avatar')
  @Header('Cache-Control', 'no-store')
  @Header('X-Robots-Tag', 'noindex, nofollow, noarchive')
  async avatar(@Param('shareId') shareId: string, @Res({ passthrough: true }) response: Response) {
    const result = await this.sharing.media(shareId);
    response.setHeader('Content-Type', result.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get(':shareId/badges/:slug/icon')
  @Header('Cache-Control', 'no-store')
  @Header('X-Robots-Tag', 'noindex, nofollow, noarchive')
  async badge(
    @Param('shareId') shareId: string,
    @Param('slug') slug: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.sharing.media(shareId, slug);
    response.setHeader('Content-Type', result.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }
}
