import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  requestClosureSchema,
  closureResponseSchema,
  closureQueueSchema,
  closureDecisionSchema,
  evidenceRequestSchema,
  preservationSchema,
} from '@sosyospark/contracts';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AccountControlsService } from './account-controls.service.js';
type Auth = { user: { id: string; platformRole: string } };
function superAdmin(auth: Auth) {
  if (auth.user.platformRole !== 'super_admin') throw new ForbiddenException();
  return auth.user.id;
}

@Controller()
@UseGuards(SessionGuard)
export class AccountControlsController {
  constructor(@Inject(AccountControlsService) private readonly service: AccountControlsService) {}
  @Get('account/closure')
  @Header('Cache-Control', 'private, no-store')
  async current(@CurrentAuth() auth: Auth) {
    return closureResponseSchema.parse(await this.service.current(auth.user.id));
  }

  @Post('account/closure')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'private, no-store')
  async request(
    @CurrentAuth() auth: Auth,
    @Body(new ZodValidationPipe(requestClosureSchema)) body: unknown,
  ) {
    return closureResponseSchema.parse(
      await this.service.request(auth.user.id, requestClosureSchema.parse(body)),
    );
  }

  @Post('account/closure/:id/cancel')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'private, no-store')
  async cancel(@CurrentAuth() auth: Auth, @Param('id', new ParseUUIDPipe()) id: string) {
    return closureResponseSchema.parse(await this.service.cancel(auth.user.id, id));
  }

  @Get('admin/account-closures')
  @Header('Cache-Control', 'private, no-store')
  async queue(@CurrentAuth() auth: Auth) {
    return closureQueueSchema.parse(await this.service.queue(superAdmin(auth)));
  }

  @Post('admin/account-closures/:id')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'private, no-store')
  async decide(
    @CurrentAuth() auth: Auth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(closureDecisionSchema)) body: unknown,
  ) {
    return closureResponseSchema.parse(
      await this.service.decide(
        superAdmin(auth),
        id,
        closureDecisionSchema.parse(body).decision === 'approve',
      ),
    );
  }

  @Post('admin/users/:id/preservation')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'private, no-store')
  async preserve(
    @CurrentAuth() auth: Auth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(preservationSchema)) body: unknown,
  ) {
    return this.service.preserve(superAdmin(auth), id, preservationSchema.parse(body));
  }

  @Post('admin/users/:id/evidence')
  @HttpCode(200)
  @UseGuards(OriginGuard)
  async download(
    @CurrentAuth() auth: Auth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(evidenceRequestSchema)) body: unknown,
    @Res() res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const result = await this.service.evidence(
      superAdmin(auth),
      id,
      evidenceRequestSchema.parse(body),
    );
    res.setHeader('Content-Disposition', 'attachment; filename="sosyospark-' + id + '.json"');
    res.setHeader('X-Content-SHA256', result.sha256);
    res.type('application/json').send(result.bytes);
  }
}
