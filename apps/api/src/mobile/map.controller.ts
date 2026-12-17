import {
  Body,
  Controller,
  type ExecutionContext,
  Get,
  Inject,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  mapConsentSchema,
  mapSampleSchema,
  mapVenueInputSchema,
  type MapConsent,
  type MapSample,
  type MapVenueInput,
} from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { CurrentAuth, SessionGuard, type AuthenticatedRequest } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { MobileEnabledGuard } from './mobile.controller.js';
import { BusinessLocationService } from '../organizations/business-location.service.js';
import { LiveMapService } from './map.service.js';
type Auth = NonNullable<AuthenticatedRequest['auth']>;
@Injectable()
export class NativeMapGuard {
  constructor(@Inject(RateLimitService) private limits: RateLimitService) {}
  async canActivate(ctx: ExecutionContext) {
    const http = ctx.switchToHttp(),
      req = http.getRequest<AuthenticatedRequest>();
    http.getResponse<Response>().setHeader('Cache-Control', 'private, no-store');
    if (!req.auth || req.headers['sec-fetch-site'] || req.headers['x-sosyospark-native'] !== '1')
      throw new NotFoundException();
    const action = ctx.getHandler().name;
    await this.limits.assertUserAction(
      req.auth.user.id,
      'mobile.map.' + action,
      action === 'sample' ? 10 : 30,
      60,
    );
    return true;
  }
}
@Controller('mobile/map')
@UseGuards(MobileEnabledGuard, SessionGuard, OriginGuard, NativeMapGuard)
export class MapController {
  constructor(
    @Inject(BusinessLocationService) private venues: BusinessLocationService,
    @Inject(LiveMapService) private service: LiveMapService,
  ) {}
  @Get()
  @UseGuards(MemberAccountGuard)
  read(@CurrentAuth() a: Auth) {
    return this.service.read(a.user.id);
  }
  @Get('settings')
  @UseGuards(MemberAccountGuard)
  settings(@CurrentAuth() a: Auth) {
    return this.service.settings(a.user.id, a.sessionId);
  }
  @Post('settings')
  @UseGuards(MemberAccountGuard)
  save(@CurrentAuth() a: Auth, @Body(new ZodValidationPipe(mapConsentSchema)) v: MapConsent) {
    return this.service.save(a.user.id, a.sessionId, v);
  }
  @Post('sample')
  @UseGuards(MemberAccountGuard)
  sample(@CurrentAuth() a: Auth, @Body(new ZodValidationPipe(mapSampleSchema)) v: MapSample) {
    return this.service.sample(a.user.id, a.sessionId, v);
  }
  @Get('venue/:profile')
  venue(@CurrentAuth() a: Auth, @Param('profile', new ParseUUIDPipe()) profile: string) {
    return this.venues.venue(a.user.id, profile);
  }
  @Post('venue')
  confirm(
    @CurrentAuth() a: Auth,
    @Body(new ZodValidationPipe(mapVenueInputSchema)) v: MapVenueInput,
  ) {
    return this.venues.confirm(a.user.id, v);
  }
}
