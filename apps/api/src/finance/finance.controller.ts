import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  adminLedgerTransactionResponseSchema,
  bankTransferRequestResponseSchema,
  bankTransferRequestsResponseSchema,
  createBankTransferRequestSchema,
  createPaymentIntentSchema,
  financeCursorQuerySchema,
  iyzicoCallbackSchema,
  paymentIntentResponseSchema,
  providerConfigsResponseSchema,
  rejectBankTransferRequestSchema,
  updateProviderConfigSchema,
  walletResponseSchema,
  walletPaymentResultResponseSchema,
  walletTransactionsResponseSchema,
} from '@sosyospark/contracts/finance';
import type { Request, Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { FinanceService } from './finance.service.js';
import type { PaymentProvider } from './payment-providers.js';

@Controller('wallet')
export class WalletController {
  constructor(@Inject(FinanceService) private readonly finance: FinanceService) {}

  @Get()
  @UseGuards(SessionGuard)
  async get(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return walletResponseSchema.parse({ wallet: await this.finance.wallet(auth.user.id) });
  }

  @Get('transactions')
  @UseGuards(SessionGuard)
  async transactions(
    @Query(new ZodValidationPipe(financeCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return walletTransactionsResponseSchema.parse(
      await this.finance.walletTransactions(auth.user.id, financeCursorQuerySchema.parse(query)),
    );
  }

  @Post('bank-transfer-requests')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createBankTransfer(
    @Body(new ZodValidationPipe(createBankTransferRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return bankTransferRequestResponseSchema.parse(
      await this.finance.createBankTransferRequest(
        auth.user.id,
        createBankTransferRequestSchema.parse(body),
      ),
    );
  }

  @Post('payment-intents')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard, SessionGuard)
  async createPaymentIntent(
    @Body(new ZodValidationPipe(createPaymentIntentSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return paymentIntentResponseSchema.parse({
      paymentIntent: await this.finance.createPaymentIntent(
        auth.user.id,
        createPaymentIntentSchema.parse(body),
        req.ip,
      ),
    });
  }

  @Get('payment-intents/:publicId')
  @UseGuards(SessionGuard)
  async paymentIntentResult(
    @Param('publicId', new ParseUUIDPipe({ version: '4' })) publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return walletPaymentResultResponseSchema.parse({
      paymentIntent: await this.finance.walletPaymentResult(auth.user.id, publicId),
    });
  }
}

@Controller('organizations/:publicId/wallet')
export class OrganizationWalletController {
  constructor(@Inject(FinanceService) private readonly finance: FinanceService) {}

  @Get()
  @UseGuards(SessionGuard)
  async get(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return walletResponseSchema.parse({
      wallet: await this.finance.businessWallet(auth.user.id, publicId),
    });
  }

  @Get('transactions')
  @UseGuards(SessionGuard)
  async transactions(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(financeCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return walletTransactionsResponseSchema.parse(
      await this.finance.businessWalletTransactions(
        auth.user.id,
        publicId,
        financeCursorQuerySchema.parse(query),
      ),
    );
  }
}

@Controller('payments/webhooks')
export class PaymentWebhooksController {
  constructor(@Inject(FinanceService) private readonly finance: FinanceService) {}

  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Param('provider') provider: PaymentProvider,
    @Body() body: Record<string, unknown>,
    @Headers('x-iyz-signature-v3') iyzicoSignature: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    if (provider === 'iyzico') {
      await this.finance.handleIyzicoWebhook(body, iyzicoSignature);
    } else {
      await this.finance.handleWebhook(provider, body);
    }
    return { ok: true };
  }
}

@Controller('payments/callbacks')
export class PaymentCallbacksController {
  constructor(@Inject(FinanceService) private readonly finance: FinanceService) {}

  @Post('iyzico')
  async iyzico(
    @Body(new ZodValidationPipe(iyzicoCallbackSchema)) body: unknown,
    @Res() res: Response,
  ) {
    setNoStore(res);
    const input = iyzicoCallbackSchema.parse(body);
    const result = await this.finance.handleIyzicoCallback(input.token);
    res.redirect(HttpStatus.SEE_OTHER, this.finance.iyzicoReturnUrl(result.publicId));
  }
}

@Controller('admin/finance')
export class AdminFinanceController {
  constructor(@Inject(FinanceService) private readonly finance: FinanceService) {}

  @Get('eft-requests')
  @UseGuards(SessionGuard)
  async eftRequests(
    @Query(new ZodValidationPipe(financeCursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return bankTransferRequestsResponseSchema.parse(
      await this.finance.adminEftRequests(auth.user.id, financeCursorQuerySchema.parse(query)),
    );
  }

  @Post('eft-requests/:publicId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approveEft(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    await this.finance.approveEft(auth.user.id, publicId);
    return { ok: true };
  }

  @Post('eft-requests/:publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async rejectEft(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(rejectBankTransferRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = rejectBankTransferRequestSchema.parse(body);
    await this.finance.rejectEft(auth.user.id, publicId, input.reason);
    return { ok: true };
  }

  @Get('providers')
  @UseGuards(SessionGuard)
  async providers(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return providerConfigsResponseSchema.parse(await this.finance.providers(auth.user.id));
  }

  @Patch('providers/:provider')
  @UseGuards(OriginGuard, SessionGuard)
  async updateProvider(
    @Param('provider') provider: PaymentProvider,
    @Body(new ZodValidationPipe(updateProviderConfigSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return providerConfigsResponseSchema.parse(
      await this.finance.updateProvider(
        auth.user.id,
        provider,
        updateProviderConfigSchema.parse(body),
      ),
    );
  }

  @Get('transactions/:publicId')
  @UseGuards(SessionGuard)
  async transaction(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return adminLedgerTransactionResponseSchema.parse({
      transaction: await this.finance.adminTransaction(auth.user.id, publicId),
    });
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
