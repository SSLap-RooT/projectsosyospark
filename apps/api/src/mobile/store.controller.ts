import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  mobileStoreCatalogSchema,
  mobileStoreCheckoutSchema,
  mobileStorePurchaseResultSchema,
  prepareMobileStorePurchaseSchema,
  verifyMobileStorePurchaseSchema,
} from '@sosyospark/contracts';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { MobileEnabledGuard } from './mobile.controller.js';
import { MobileStoreService } from './store.service.js';
import { PlayProviderError } from './play-provider.js';

@Controller('mobile/store')
@UseGuards(MobileEnabledGuard, SessionGuard)
export class MobileStoreController {
  constructor(
    @Inject(MobileStoreService) private readonly store: MobileStoreService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}
  @Get('catalog') @Header('Cache-Control', 'no-store') catalog(
    @CurrentAuth() auth: { user: { id: string } },
  ) {
    return mobileStoreCatalogSchema.parse(this.store.catalog(auth.user.id));
  }
  @Post('prepare')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async prepare(
    @CurrentAuth() auth: { user: { id: string } },
    @Body(new ZodValidationPipe(prepareMobileStorePurchaseSchema)) body: unknown,
  ) {
    await this.limits.assertUserAction(auth.user.id, 'mobile.store.prepare', 10, 60);
    return mobileStoreCheckoutSchema.parse(
      await this.store.prepare(auth.user.id, prepareMobileStorePurchaseSchema.parse(body)),
    );
  }
  @Post('verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(OriginGuard)
  async verify(
    @CurrentAuth() auth: { user: { id: string } },
    @Body(new ZodValidationPipe(verifyMobileStorePurchaseSchema)) body: unknown,
  ) {
    await this.limits.assertUserAction(auth.user.id, 'mobile.store.verify', 30, 60);
    try {
      return mobileStorePurchaseResultSchema.parse(
        await this.store.verify(auth.user.id, verifyMobileStorePurchaseSchema.parse(body)),
      );
    } catch (error) {
      if (error instanceof PlayProviderError) {
        if (error.code === 'STORE_PURCHASE_PENDING') return { status: 'pending', publicId: null };
        throw new HttpException(
          { code: error.code, message: error.code },
          error.code.includes('UNAVAILABLE') || error.code.includes('AUTHENTICATION') ? 503 : 400,
        );
      }
      throw error;
    }
  }
}
