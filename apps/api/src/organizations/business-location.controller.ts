import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  businessReviewSchema,
  mapVenueInputSchema,
  type MapVenueInput,
} from '@sosyospark/contracts';
import { OriginGuard } from '../auth/origin.guard.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { CurrentAuth, SessionGuard, type AuthenticatedRequest } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BusinessLocationService } from './business-location.service.js';
type Auth = NonNullable<AuthenticatedRequest['auth']>;
@Controller('business-locations')
@UseGuards(SessionGuard, OriginGuard)
export class BusinessLocationController {
  constructor(
    @Inject(BusinessLocationService) private service: BusinessLocationService,
    @Inject(RateLimitService) private limits: RateLimitService,
  ) {}
  @Get(':profile')
  @Header('Cache-Control', 'private, no-store')
  async venue(@CurrentAuth() a: Auth, @Param('profile', new ParseUUIDPipe()) profile: string) {
    await this.limits.assertUserAction(a.user.id, 'business.location.read', 60, 60);
    return this.service.venue(a.user.id, profile);
  }
  @Post()
  @Header('Cache-Control', 'private, no-store')
  async confirm(
    @CurrentAuth() a: Auth,
    @Body(new ZodValidationPipe(mapVenueInputSchema)) v: MapVenueInput,
  ) {
    await this.limits.assertUserAction(a.user.id, 'business.location.confirm', 15, 60);
    return this.service.confirm(a.user.id, v);
  }
}
@Controller('admin/business-locations')
@UseGuards(SessionGuard, OriginGuard)
export class BusinessLocationReviewController {
  constructor(@Inject(BusinessLocationService) private service: BusinessLocationService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentAuth() a: Auth) {
    return this.service.pending(a.user.id);
  }
  @Post(':id')
  @Header('Cache-Control', 'private, no-store')
  review(
    @CurrentAuth() a: Auth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(businessReviewSchema))
    v: ReturnType<typeof businessReviewSchema.parse>,
  ) {
    return this.service.review(
      a.user.id,
      id,
      v.decision,
      v.decision === 'rejected' ? v.reason : null,
    );
  }
}
