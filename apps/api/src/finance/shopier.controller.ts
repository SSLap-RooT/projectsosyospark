import { Body, Controller, Get, Header, Inject, Post, UseGuards } from '@nestjs/common';
import {
  paymentSearch,
  paymentRequest,
  shopierAction,
  shopierCheckout,
} from '@sosyospark/contracts';
import { OriginGuard } from '../auth/origin.guard.js';
import { SessionGuard, CurrentAuth } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ShopierService } from './shopier.service.js';
type Auth = { user: { id: string } };
@Controller('admin/finance/shopier')
@UseGuards(SessionGuard)
export class ShopierAdminController {
  constructor(@Inject(ShopierService) private readonly store: ShopierService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  read(@CurrentAuth() auth: Auth) {
    return this.store.offers(auth.user.id);
  }
  @Post('payments')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'no-store')
  payments(@CurrentAuth() auth: Auth, @Body(new ZodValidationPipe(paymentSearch)) input: unknown) {
    return this.store.payments(auth.user.id, paymentSearch.parse(input));
  }
  @Post('review')
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'no-store')
  review(@CurrentAuth() auth: Auth, @Body(new ZodValidationPipe(paymentRequest)) input: unknown) {
    return this.store.review(auth.user.id, paymentRequest.parse(input));
  }
  @Post()
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'no-store')
  save(@CurrentAuth() auth: Auth, @Body(new ZodValidationPipe(shopierAction)) input: unknown) {
    return this.store.change(auth.user.id, shopierAction.parse(input));
  }
}
@Controller('purchases/shopier')
@UseGuards(SessionGuard)
export class ShopierCheckoutController {
  constructor(@Inject(ShopierService) private readonly store: ShopierService) {}
  @Get('catalog')
  @Header('Cache-Control', 'no-store')
  catalog() {
    return this.store.storefront();
  }
  @Post()
  @UseGuards(OriginGuard)
  @Header('Cache-Control', 'no-store')
  create(@CurrentAuth() auth: Auth, @Body(new ZodValidationPipe(shopierCheckout)) input: unknown) {
    return this.store.checkout(auth.user.id, shopierCheckout.parse(input));
  }
}
