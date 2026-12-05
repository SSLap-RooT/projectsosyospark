import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  editorialImportSchema,
  editorialUpdateSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { EditorialNewsService } from './editorial-news.service.js';

@Controller('admin/editorial-news')
@UseGuards(SessionGuard, OriginGuard)
export class EditorialNewsController {
  constructor(@Inject(EditorialNewsService) private readonly editorial: EditorialNewsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(
    @CurrentAuth() auth: { user: SessionUser },
    @Query('cursor', new ParseUUIDPipe({ optional: true })) cursor?: string,
  ) {
    return this.editorial.list(auth.user.id, cursor);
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
}
