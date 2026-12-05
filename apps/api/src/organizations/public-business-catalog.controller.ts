import {
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import { publicBusinessCatalogSchema } from '@sosyospark/contracts';
import type { Response } from 'express';
import { BusinessProfileService } from './business-profile.service.js';

const catalogImageKinds = { menu: 'menu', gallery: 'gallery' } as const;

@Controller('public/organizations/:slug/catalog')
export class PublicBusinessCatalogController {
  constructor(@Inject(BusinessProfileService) private readonly profiles: BusinessProfileService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async catalog(@Param('slug') slug: string) {
    return publicBusinessCatalogSchema.parse(await this.profiles.anonymousCatalog(slug));
  }

  @Get(':kind/:publicId')
  @Header('Cache-Control', 'no-store')
  async image(
    @Param('slug') slug: string,
    @Param('kind', new ParseEnumPipe(catalogImageKinds)) kind: keyof typeof catalogImageKinds,
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.profiles.anonymousCatalogImage(slug, publicId, kind);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }
}
