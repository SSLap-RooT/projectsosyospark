import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  editorialAiSettingsUpdateSchema,
  editorialAiTestRequestSchema,
  editorialImportSchema,
  editorialModelCatalogRequestSchema,
  editorialUpdateSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { EditorialNewsService } from './editorial-news.service.js';
import { EditorialSettingsService } from './editorial-settings.service.js';

@Controller('admin/editorial-news')
@UseGuards(SessionGuard, OriginGuard)
export class EditorialNewsController {
  constructor(
    @Inject(EditorialNewsService) private readonly editorial: EditorialNewsService,
    @Inject(EditorialSettingsService) private readonly settings: EditorialSettingsService,
  ) {}

  @Get('settings')
  @Header('Cache-Control', 'private, no-store')
  getSettings(@CurrentAuth() auth: { user: SessionUser }) {
    return this.settings.settings(auth.user.id);
  }

  @Patch('settings')
  @Header('Cache-Control', 'private, no-store')
  saveSettings(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(editorialAiSettingsUpdateSchema)) input: unknown,
  ) {
    return this.settings.update(auth.user.id, editorialAiSettingsUpdateSchema.parse(input));
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(
    @CurrentAuth() auth: { user: SessionUser },
    @Query('cursor', new ParseUUIDPipe({ optional: true })) cursor?: string,
  ) {
    return this.editorial.list(auth.user.id, cursor);
  }

  @Post('settings/models')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  models(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(editorialModelCatalogRequestSchema)) input: unknown,
  ) {
    return this.editorial.modelCatalog(
      auth.user.id,
      editorialModelCatalogRequestSchema.parse(input),
    );
  }

  @Post('settings/test')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  testConnection(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(editorialAiTestRequestSchema)) input: unknown,
  ) {
    return this.editorial.testConnection(auth.user.id, editorialAiTestRequestSchema.parse(input));
  }

  @Post('import')
  @Header('Cache-Control', 'private, no-store')
  import(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(editorialImportSchema)) input: unknown,
  ) {
    return this.editorial.import(auth.user.id, editorialImportSchema.parse(input));
  }

  @Patch(':publicId')
  @Header('Cache-Control', 'private, no-store')
  update(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(editorialUpdateSchema)) input: unknown,
  ) {
    return this.editorial.update(auth.user.id, publicId, editorialUpdateSchema.parse(input));
  }

  @Get(':publicId/image')
  @Header('Cache-Control', 'private, no-store')
  async image(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.editorial.image(auth.user.id, publicId);
    response.setHeader('Content-Type', result.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }
}
