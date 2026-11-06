import { z } from 'zod';
import { participationPackageSchema } from './participation.js';

export const financeCursorQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const amountKurusSchema = z.union([
  z.string().regex(/^[1-9][0-9]*$/),
  z.number().int().positive(),
]);
export const paymentProviderSchema = z.enum(['paytr', 'shopier', 'iyzico']);
export const paymentPurposeSchema = z.enum([
  'wallet_topup',
  'auction_obligation',
  'participation_purchase',
  'premium_purchase',
  'ad_purchase',
]);

export const walletSchema = z.object({
  currency: z.literal('TRY'),
  availableBalanceKurus: z.string(),
});

export const walletTransactionSchema = z.object({
  publicId: z.string().uuid(),
  transactionType: z.string(),
  descriptionCode: z.string(),
  amountKurus: z.string(),
  direction: z.enum(['in', 'out']),
  createdAt: z.string().datetime(),
});

export const walletResponseSchema = z.object({ wallet: walletSchema });
export const walletTransactionsResponseSchema = z.object({
  transactions: z.array(walletTransactionSchema),
  nextCursor: z.string().nullable(),
});

export const createBankTransferRequestSchema = z
  .object({
    amountKurus: amountKurusSchema,
  })
  .strict();

export const bankTransferRequestSchema = z.object({
  publicId: z.string().uuid(),
  amountKurus: z.string(),
  referenceCode: z.string(),
  status: z.enum(['pending', 'approved', 'rejected', 'cancelled']),
  reviewedAt: z.string().datetime().nullable(),
  rejectionReason: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const bankTransferBankInfoSchema = z.object({
  iban: z.string(),
  accountName: z.string(),
  bankName: z.string(),
});

export const bankTransferRequestResponseSchema = z.object({
  request: bankTransferRequestSchema,
  bankInfo: bankTransferBankInfoSchema,
});

export const bankTransferRequestsResponseSchema = z.object({
  requests: z.array(bankTransferRequestSchema),
  nextCursor: z.string().nullable(),
});

export const rejectBankTransferRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(1000),
  })
  .strict();

export const providerConfigSchema = z.object({
  provider: paymentProviderSchema,
  enabled: z.boolean(),
  environment: z.enum(['test', 'live']),
  credentialVersion: z.number().int().nonnegative(),
  credentialsMasked: z.boolean(),
  updatedAt: z.string().datetime(),
});

export const providerConfigsResponseSchema = z.object({
  providers: z.array(providerConfigSchema),
});

export const updateProviderConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    environment: z.enum(['test', 'live']).optional(),
    credentials: z.record(z.string(), z.string()).optional(),
  })
  .strict();

export function normalizeIyzicoGsmNumber(value: string): string {
  const compact = value.trim().replace(/[\s()-]/g, '');
  if (/^05\d{9}$/.test(compact)) return `+9${compact}`;
  if (/^5\d{9}$/.test(compact)) return `+90${compact}`;
  if (/^905\d{9}$/.test(compact)) return `+${compact}`;
  return compact;
}

export const iyzicoBuyerSupplementSchema = z
  .object({
    identityNumber: z.string().regex(/^\d{11}$/),
    gsmNumber: z
      .string()
      .transform(normalizeIyzicoGsmNumber)
      .pipe(z.string().regex(/^\+905\d{9}$/)),
    registrationAddress: z.string().trim().min(10).max(500),
  })
  .strict();

export const directPurchaseSchema = z.discriminatedUnion('purpose', [
  z
    .object({
      purpose: z.literal('participation_purchase'),
      organizationProfilePublicId: z.string().uuid(),
      quantity: participationPackageSchema,
      idempotencyKey: z.string().min(8).max(180),
      iyzicoBuyer: iyzicoBuyerSupplementSchema,
    })
    .strict(),
  z
    .object({
      purpose: z.literal('premium_purchase'),
      planPublicId: z.string().uuid(),
      idempotencyKey: z.string().min(8).max(180),
      iyzicoBuyer: iyzicoBuyerSupplementSchema,
    })
    .strict(),
  z
    .object({
      purpose: z.literal('ad_purchase'),
      campaignPublicId: z.string().uuid(),
      idempotencyKey: z.string().min(8).max(180),
      iyzicoBuyer: iyzicoBuyerSupplementSchema,
    })
    .strict(),
]);
export type DirectPurchase = z.infer<typeof directPurchaseSchema>;

export const createPaymentIntentSchema = z
  .object({
    provider: paymentProviderSchema,
    purpose: paymentPurposeSchema.default('wallet_topup'),
    amountKurus: amountKurusSchema,
    idempotencyKey: z.string().trim().min(8).max(180),
    auctionPaymentObligationPublicId: z.string().uuid().optional(),
    iyzicoBuyer: iyzicoBuyerSupplementSchema.optional(),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.provider === 'iyzico' && !input.iyzicoBuyer) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['iyzicoBuyer'],
        message: 'iyzico buyer identity, mobile number and registration address are required',
      });
    }
    if (input.provider === 'iyzico' && input.purpose !== 'wallet_topup') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['purpose'],
        message: 'iyzico is currently available only for wallet top-up',
      });
    }
    if (input.provider !== 'iyzico' && input.iyzicoBuyer) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['iyzicoBuyer'],
        message: 'iyzico buyer data is only accepted for iyzico payments',
      });
    }
  });

export const paymentIntentSchema = z.object({
  publicId: z.string().uuid(),
  provider: paymentProviderSchema,
  purpose: paymentPurposeSchema,
  amountKurus: z.string(),
  currency: z.literal('TRY'),
  status: z.enum(['created', 'pending', 'succeeded', 'failed', 'cancelled', 'expired']),
  providerReference: z.string().nullable(),
  redirectUrl: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const paymentIntentResponseSchema = z.object({ paymentIntent: paymentIntentSchema });

export const walletPaymentResultSchema = paymentIntentSchema.pick({
  publicId: true,
  amountKurus: true,
  currency: true,
  status: true,
});

export const walletPaymentResultResponseSchema = z.object({
  paymentIntent: walletPaymentResultSchema,
});

export const iyzicoCallbackSchema = z
  .object({
    token: z.string().trim().min(1).max(180),
  })
  .strict();

export const adminLedgerTransactionSchema = z.object({
  publicId: z.string().uuid(),
  transactionType: z.string(),
  status: z.enum(['posted', 'reversed']),
  correlationId: z.string(),
  descriptionCode: z.string(),
  createdAt: z.string().datetime(),
  entries: z.array(
    z.object({
      accountPublicId: z.string().uuid(),
      ownerType: z.enum(['platform', 'user', 'organization_profile']),
      accountType: z.string(),
      direction: z.enum(['debit', 'credit']),
      amountKurus: z.string(),
    }),
  ),
});

export const adminLedgerTransactionResponseSchema = z.object({
  transaction: adminLedgerTransactionSchema,
});

export type FinanceCursorQuery = z.infer<typeof financeCursorQuerySchema>;
export type CreateBankTransferRequest = z.infer<typeof createBankTransferRequestSchema>;
export type BankTransferRequest = z.infer<typeof bankTransferRequestSchema>;
export type ProviderConfig = z.infer<typeof providerConfigSchema>;
export type UpdateProviderConfig = z.infer<typeof updateProviderConfigSchema>;
export type CreatePaymentIntent = z.infer<typeof createPaymentIntentSchema>;
export type IyzicoBuyerSupplement = z.infer<typeof iyzicoBuyerSupplementSchema>;
export type IyzicoCallback = z.infer<typeof iyzicoCallbackSchema>;
