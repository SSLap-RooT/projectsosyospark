import { rejectAutomaticAdPurchase } from '../ads/manual-ad-policy.js';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import type {
  CreateBankTransferRequest,
  CreatePaymentIntent,
  DirectPurchase,
  FinanceCursorQuery,
  UpdateProviderConfig,
} from '@sosyospark/contracts/finance';
import type { DatabaseClient } from '@sosyospark/database';
import { finalizePaidOfficialHost } from '../event-hosting/official-host-finalization.js';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';
import {
  IyzicoProvider,
  IyzicoProviderError,
  type IyzicoBuyer,
  type IyzicoVerifiedPayment,
} from './iyzico-provider.js';
import { adapterFor, type PaymentProvider, type ProviderCredentials } from './payment-providers.js';
import { DirectPurchasesService } from './direct-purchases.service.js';

// postgres-js transaction helper overloads are not exported through the database facade.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

interface LedgerEntryInput {
  accountId: string;
  direction: 'debit' | 'credit';
  amountKurus: string;
}

interface PostLedgerInput {
  transactionType: string;
  correlationId: string;
  idempotencyActorId: string | null;
  idempotencyOperation: string;
  idempotencyKey: string;
  descriptionCode: string;
  createdByUserId: string | null;
  entries: LedgerEntryInput[];
}

@Injectable()
export class FinancialLedgerService {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async post(input: PostLedgerInput): Promise<{ id: string; publicId: string }> {
    return this.database.sql.begin((sql) => this.postInTransaction(sql, input));
  }

  async postInTransaction(
    sql: Query,
    input: PostLedgerInput,
  ): Promise<{ id: string; publicId: string }> {
    const requestHash = hashJson({
      transactionType: input.transactionType,
      correlationId: input.correlationId,
      descriptionCode: input.descriptionCode,
      entries: input.entries,
    });
    const existing = (
      await sql<{ id: string; public_id: string; request_hash: string }[]>`
          select id, public_id, request_hash
          from ledger_transactions
          where idempotency_actor_id is not distinct from ${input.idempotencyActorId}
            and idempotency_operation = ${input.idempotencyOperation}
            and idempotency_key = ${input.idempotencyKey}
          limit 1
        `
    )[0];
    if (existing) {
      if (existing.request_hash !== requestHash) {
        throwError('IDEMPOTENCY_PAYLOAD_MISMATCH', 'Idempotency key reused with different payload');
      }
      return { id: existing.id, publicId: existing.public_id };
    }
    this.assertBalanced(input.entries);
    await this.assertAccountsWritable(
      sql,
      input.entries.map((entry) => entry.accountId),
    );
    const tx = (
      await sql<{ id: string; public_id: string }[]>`
          insert into ledger_transactions (
            transaction_type, correlation_id, idempotency_actor_id, idempotency_operation,
            idempotency_key, request_hash, description_code, created_by_user_id
          )
          values (
            ${input.transactionType}, ${input.correlationId}, ${input.idempotencyActorId},
            ${input.idempotencyOperation}, ${input.idempotencyKey}, ${requestHash},
            ${input.descriptionCode}, ${input.createdByUserId}
          )
          returning id, public_id
        `
    )[0];
    if (!tx) throwError('LEDGER_POST_FAILED', 'Ledger transaction could not be posted');
    for (const entry of input.entries) {
      await sql`
        insert into ledger_entries (transaction_id, account_id, direction, amount_kurus)
        values (${tx.id}, ${entry.accountId}, ${entry.direction}, ${entry.amountKurus})
      `;
      const account = (
        await sql<{ account_type: string }[]>`
          select account_type from ledger_accounts where id = ${entry.accountId} limit 1
        `
      )[0];
      if (
        !['user_wallet_liability', 'business_wallet_liability'].includes(
          account?.account_type ?? '',
        )
      ) {
        continue;
      }
      const delta =
        entry.direction === 'credit' ? BigInt(entry.amountKurus) : -BigInt(entry.amountKurus);
      if (delta < 0n) {
        const updated = await sql<{ account_id: string }[]>`
          update wallet_balance_snapshots
          set balance_kurus = wallet_balance_snapshots.balance_kurus + ${delta.toString()},
              updated_at = now()
          where account_id = ${entry.accountId}
            and wallet_balance_snapshots.balance_kurus + ${delta.toString()} >= 0
          returning account_id
        `;
        if (updated.length === 0) {
          throwError('INSUFFICIENT_WALLET_BALANCE', 'Wallet balance is insufficient');
        }
        continue;
      }
      await sql`
          insert into wallet_balance_snapshots (account_id, balance_kurus)
          values (${entry.accountId}, ${delta.toString()})
          on conflict (account_id) do update
          set balance_kurus = wallet_balance_snapshots.balance_kurus + ${delta.toString()},
              updated_at = now()
        `;
    }
    return { id: tx.id, publicId: tx.public_id };
  }

  async reverse(
    transactionPublicId: string,
    input: {
      actorUserId: string | null;
      idempotencyKey: string;
      reasonCode: string;
    },
  ): Promise<{ id: string; publicId: string }> {
    return this.database.sql.begin((sql) =>
      this.reverseInTransaction(sql, transactionPublicId, input),
    );
  }

  async reverseInTransaction(
    sql: Query,
    transactionPublicId: string,
    input: {
      actorUserId: string | null;
      idempotencyKey: string;
      reasonCode: string;
    },
  ): Promise<{ id: string; publicId: string }> {
    const source = (
      await sql<{ id: string; public_id: string; status: string }[]>`
          select id, public_id, status
          from ledger_transactions
          where public_id = ${transactionPublicId}
          for update
        `
    )[0];
    if (!source) throwError('LEDGER_TRANSACTION_NOT_FOUND', 'Ledger transaction not found', 404);
    if (source.status === 'reversed') {
      throwError('LEDGER_ALREADY_REVERSED', 'Ledger transaction already reversed');
    }
    const entries = await sql<
      { account_id: string; direction: 'debit' | 'credit'; amount_kurus: string }[]
    >`
        select account_id, direction, amount_kurus::text
        from ledger_entries
        where transaction_id = ${source.id}
        order by created_at asc
      `;
    const reversed = await this.postInTransaction(sql, {
      transactionType: 'reversal',
      correlationId: source.public_id,
      idempotencyActorId: input.actorUserId,
      idempotencyOperation: 'ledger.reversal',
      idempotencyKey: input.idempotencyKey,
      descriptionCode: input.reasonCode,
      createdByUserId: input.actorUserId,
      entries: entries.map(
        (entry: { account_id: string; direction: 'debit' | 'credit'; amount_kurus: string }) => ({
          accountId: entry.account_id,
          direction: entry.direction === 'debit' ? 'credit' : 'debit',
          amountKurus: entry.amount_kurus,
        }),
      ),
    });
    await sql`
        update ledger_transactions
        set status = 'reversed'
        where id = ${source.id}
      `;
    await sql`
        update ledger_transactions
        set reversed_transaction_id = ${source.id}
        where id = ${reversed.id}
      `;
    return reversed;
  }

  async ensurePlatformAccount(
    sql: Query,
    accountType:
      | 'platform_cash_eft'
      | 'platform_cash_paytr'
      | 'platform_cash_shopier'
      | 'payment_provider_clearing'
      | 'platform_revenue',
  ): Promise<string> {
    const existing = (
      await sql<{ id: string }[]>`
        select id from ledger_accounts
        where owner_type = 'platform' and owner_id is null and account_type = ${accountType}
          and currency = 'TRY'
        limit 1
      `
    )[0];
    if (existing) return existing.id;
    const row = (
      await sql<{ id: string }[]>`
        insert into ledger_accounts (owner_type, owner_id, account_type)
        values ('platform', null, ${accountType})
        returning id
      `
    )[0];
    if (!row) throwError('LEDGER_ACCOUNT_CREATE_FAILED', 'Ledger account could not be created');
    return row.id;
  }

  async ensureUserWalletAccount(sql: Query, userId: string): Promise<string> {
    return this.ensureOwnerAccount(sql, 'user', userId, 'user_wallet_liability');
  }

  async ensureBusinessWalletAccount(sql: Query, organizationProfileId: string): Promise<string> {
    return this.ensureOwnerAccount(
      sql,
      'organization_profile',
      organizationProfileId,
      'business_wallet_liability',
    );
  }

  async confirmAuctionManualEft(publicId: string, actorUserId: string): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      const auction = (
        await sql<{ id: string; status: string }[]>`
          select id, status from event_auctions where public_id = ${publicId} for update
        `
      )[0];
      if (!auction || auction.status !== 'payment_pending') return;
      const obligation = (
        await sql<
          {
            id: string;
            amount_due_kurus: string;
            organization_profile_id: string;
            status: string;
          }[]
        >`
          select id, amount_due_kurus::text, organization_profile_id, status
          from auction_payment_obligations
          where auction_id = ${auction.id} and status = 'pending'
          for update
        `
      )[0];
      if (!obligation || obligation.status !== 'pending') return;
      const platformCash = await this.ensurePlatformAccount(sql, 'platform_cash_eft');
      const revenue = await this.ensurePlatformAccount(sql, 'platform_revenue');
      const ledgerTx = await this.postInTransaction(sql, {
        transactionType: 'auction_eft_payment',
        correlationId: publicId,
        idempotencyActorId: actorUserId,
        idempotencyOperation: 'auction.payment.manual_eft',
        idempotencyKey: publicId,
        descriptionCode: 'auction_payment_manual_eft',
        createdByUserId: actorUserId,
        entries: [
          { accountId: platformCash, direction: 'debit', amountKurus: obligation.amount_due_kurus },
          { accountId: revenue, direction: 'credit', amountKurus: obligation.amount_due_kurus },
        ],
      });
      await this.confirmAuctionObligation(sql, {
        auctionId: auction.id,
        obligationId: obligation.id,
        actorUserId,
        method: 'manual_eft',
        ledgerTransactionId: ledgerTx.id,
        reason: 'manual_eft_confirmed',
      });
    });
  }

  async payAuctionFromBusinessBalance(publicId: string, actorUserId: string): Promise<void> {
    await this.database.sql.begin(async (sql) => {
      const auction = (
        await sql<{ id: string; status: string }[]>`
          select id, status from event_auctions where public_id = ${publicId} for update
        `
      )[0];
      if (!auction || auction.status !== 'payment_pending') return;
      const obligation = (
        await sql<
          {
            id: string;
            amount_due_kurus: string;
            organization_profile_id: string;
            status: string;
          }[]
        >`
          select id, amount_due_kurus::text, organization_profile_id, status
          from auction_payment_obligations
          where auction_id = ${auction.id} and status = 'pending'
            and exists (
              select 1
              from organization_profiles op
              join organization_memberships om on om.organization_id = op.organization_id
                and (om.profile_id is null or om.profile_id = op.id)
              where op.id = auction_payment_obligations.organization_profile_id
                and om.user_id = ${actorUserId} and om.status = 'active'
                and om.role in ('owner', 'admin')
            )
          for update
        `
      )[0];
      if (!obligation || obligation.status !== 'pending') return;
      const business = await this.ensureBusinessWalletAccount(
        sql,
        obligation.organization_profile_id,
      );
      const balance = await this.balanceForAccount(sql, business);
      if (balance < BigInt(obligation.amount_due_kurus)) {
        throwError('INSUFFICIENT_BUSINESS_BALANCE', 'Business balance is insufficient');
      }
      const revenue = await this.ensurePlatformAccount(sql, 'platform_revenue');
      const ledgerTx = await this.postInTransaction(sql, {
        transactionType: 'auction_business_wallet_payment',
        correlationId: publicId,
        idempotencyActorId: actorUserId,
        idempotencyOperation: 'auction.payment.business_wallet',
        idempotencyKey: publicId,
        descriptionCode: 'auction_payment_business_wallet',
        createdByUserId: actorUserId,
        entries: [
          { accountId: business, direction: 'debit', amountKurus: obligation.amount_due_kurus },
          { accountId: revenue, direction: 'credit', amountKurus: obligation.amount_due_kurus },
        ],
      });
      await this.confirmAuctionObligation(sql, {
        auctionId: auction.id,
        obligationId: obligation.id,
        actorUserId,
        method: 'wallet',
        ledgerTransactionId: ledgerTx.id,
        reason: 'business_wallet_paid',
      });
    });
  }

  private async confirmAuctionObligation(
    sql: Query,
    input: {
      auctionId: string;
      obligationId: string;
      actorUserId: string | null;
      method: 'manual_eft' | 'wallet' | 'online_provider';
      ledgerTransactionId: string;
      reason: string;
    },
  ): Promise<void> {
    await sql`
      update auction_payment_obligations
      set status = 'confirmed', confirmation_method = ${input.method},
          confirmed_by_user_id = ${input.actorUserId}, confirmed_at = now(),
          ledger_transaction_id = ${input.ledgerTransactionId}, updated_at = now()
      where id = ${input.obligationId} and status = 'pending'
    `;
    await finalizePaidOfficialHost(sql, {
      auctionId: input.auctionId,
      obligationId: input.obligationId,
      ledgerTransactionId: input.ledgerTransactionId,
    });
    await sql`
      update event_auctions
      set status = 'awarded', awarded_at = now(), updated_at = now()
      where id = ${input.auctionId}
    `;
    await sql`
      insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
      values (${input.auctionId}, 'payment_pending', 'awarded', ${input.actorUserId}, ${input.reason})
    `;
  }

  private async ensureOwnerAccount(
    sql: Query,
    ownerType: 'user' | 'organization_profile',
    ownerId: string,
    accountType: 'user_wallet_liability' | 'business_wallet_liability',
  ): Promise<string> {
    const existing = (
      await sql<{ id: string }[]>`
        select id from ledger_accounts
        where owner_type = ${ownerType} and owner_id = ${ownerId}
          and account_type = ${accountType} and currency = 'TRY'
        limit 1
      `
    )[0];
    if (existing) return existing.id;
    const row = (
      await sql<{ id: string }[]>`
        insert into ledger_accounts (owner_type, owner_id, account_type)
        values (${ownerType}, ${ownerId}, ${accountType})
        on conflict (owner_type, owner_id, account_type, currency) do update
        set status = ledger_accounts.status
        returning id
      `
    )[0];
    if (!row) throwError('LEDGER_ACCOUNT_CREATE_FAILED', 'Ledger account could not be created');
    return row.id;
  }

  private async balanceForAccount(sql: Query, accountId: string): Promise<bigint> {
    const row = (
      await sql<{ balance_kurus: string }[]>`
        select coalesce(balance_kurus, 0)::text as balance_kurus
        from wallet_balance_snapshots
        where account_id = ${accountId}
        for update
      `
    )[0];
    return BigInt(row?.balance_kurus ?? '0');
  }

  private assertBalanced(entries: LedgerEntryInput[]): void {
    if (entries.length < 2)
      throwError('LEDGER_MIN_TWO_ENTRIES', 'Ledger needs at least two entries');
    let debit = 0n;
    let credit = 0n;
    for (const entry of entries) {
      const amount = BigInt(entry.amountKurus);
      if (amount <= 0n) throwError('LEDGER_AMOUNT_POSITIVE', 'Ledger amount must be positive');
      if (entry.direction === 'debit') debit += amount;
      else credit += amount;
    }
    if (debit !== credit) throwError('LEDGER_UNBALANCED', 'Ledger transaction is unbalanced');
  }

  private async assertAccountsWritable(sql: Query, accountIds: string[]): Promise<void> {
    const rows = (await sql<{ id: string; currency: string; status: string }[]>`
      select id, currency, status from ledger_accounts where id = any(${accountIds})
    `) as { id: string; currency: string; status: string }[];
    if (rows.length !== new Set(accountIds).size)
      throwError('LEDGER_ACCOUNT_NOT_FOUND', 'Ledger account not found');
    if (rows.some((row) => row.currency !== 'TRY' || row.status !== 'active')) {
      throwError('LEDGER_ACCOUNT_NOT_WRITABLE', 'Ledger account is not writable');
    }
  }
}

@Injectable()
export class FinanceService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
    @Inject(IyzicoProvider) private readonly iyzico: IyzicoProvider,
  ) {}

  async createDirectPurchase(userId: string, input: DirectPurchase, buyerIp?: string) {
    rejectAutomaticAdPurchase(input.purpose);
    const buyer = await this.iyzicoBuyer(userId, input, buyerIp);
    try {
      return await new DirectPurchasesService(
        this.database,
        this.env,
        this.ledger,
        this.iyzico,
      ).create(userId, input, buyer);
    } catch (error) {
      if (error instanceof IyzicoProviderError) this.rethrowIyzico(error);
      throw error;
    }
  }

  async wallet(userId: string) {
    const accountId = await this.database.sql.begin((sql) =>
      this.ledger.ensureUserWalletAccount(sql, userId),
    );
    const balance = await this.balance(accountId);
    return { currency: 'TRY' as const, availableBalanceKurus: balance };
  }

  async walletTransactions(userId: string, input: FinanceCursorQuery) {
    const accountId = await this.database.sql.begin((sql) =>
      this.ledger.ensureUserWalletAccount(sql, userId),
    );
    return this.transactionsForAccount(accountId, input);
  }

  async walletPaymentResult(userId: string, publicId: string) {
    const row = (
      await this.database.sql<
        {
          public_id: string;
          amount_kurus: string;
          currency: string;
          status: string;
        }[]
      >`
        select public_id, amount_kurus::text, currency, status
        from payment_intents
        where public_id = ${publicId} and user_id = ${userId}
        limit 1
      `
    )[0];
    if (!row) throwError('PAYMENT_INTENT_NOT_FOUND', 'Payment intent not found', 404);
    return {
      publicId: row.public_id,
      amountKurus: row.amount_kurus,
      currency: row.currency,
      status: row.status,
    };
  }

  async businessWallet(userId: string, organizationPublicId: string) {
    const profile = await this.requireOwnedProfile(userId, organizationPublicId);
    const accountId = await this.database.sql.begin((sql) =>
      this.ledger.ensureBusinessWalletAccount(sql, profile.id),
    );
    const balance = await this.balance(accountId);
    return { currency: 'TRY' as const, availableBalanceKurus: balance };
  }

  async businessWalletTransactions(
    userId: string,
    organizationPublicId: string,
    input: FinanceCursorQuery,
  ) {
    const profile = await this.requireOwnedProfile(userId, organizationPublicId);
    const accountId = await this.database.sql.begin((sql) =>
      this.ledger.ensureBusinessWalletAccount(sql, profile.id),
    );
    return this.transactionsForAccount(accountId, input);
  }

  async createBankTransferRequest(userId: string, input: CreateBankTransferRequest) {
    void userId;
    void input;
    throwError(
      'WALLET_BANK_TRANSFER_DISABLED',
      'Bank transfer wallet top-up is no longer available',
      HttpStatus.BAD_REQUEST,
    );
  }

  async adminEftRequests(actorUserId: string, input: FinanceCursorQuery) {
    await this.assertFinanceAdmin(actorUserId);
    const rows = await this.database.sql<
      {
        public_id: string;
        amount_kurus: string;
        reference_code: string;
        status: string;
        reviewed_at: Date | string | null;
        rejection_reason: string | null;
        created_at: Date | string;
      }[]
    >`
      select public_id, amount_kurus::text, reference_code, status, reviewed_at, rejection_reason, created_at
      from bank_transfer_requests
      where (${input.cursor ?? null}::uuid is null or public_id < ${input.cursor ?? null}::uuid)
      order by created_at desc, public_id desc
      limit ${input.limit}
    `;
    return { requests: rows.map(bankRequest), nextCursor: next(rows, input.limit) };
  }

  async approveEft(actorUserId: string, publicId: string) {
    await this.assertFinanceAdmin(actorUserId);
    await this.database.sql.begin(async (sql) => {
      const request = (
        await sql<
          {
            id: string;
            user_id: string;
            amount_kurus: string;
            status: string;
            ledger_transaction_id: string | null;
          }[]
        >`
          select id, user_id, amount_kurus::text, status, ledger_transaction_id
          from bank_transfer_requests
          where public_id = ${publicId}
          for update
        `
      )[0];
      if (!request) throwError('EFT_REQUEST_NOT_FOUND', 'EFT request not found', 404);
      if (request.status === 'approved') return;
      if (request.status === 'pending')
        throwError('TL_WALLET_RETIRED', 'New wallet credits cannot be approved.', 410);
      if (request.status !== 'pending')
        throwError('EFT_REQUEST_NOT_PENDING', 'EFT request is not pending');
      const platformCash = await this.ledger.ensurePlatformAccount(sql, 'platform_cash_eft');
      const userWallet = await this.ledger.ensureUserWalletAccount(sql, request.user_id);
      const ledgerTx = await this.ledger.postInTransaction(sql, {
        transactionType: 'eft_wallet_topup',
        correlationId: publicId,
        idempotencyActorId: actorUserId,
        idempotencyOperation: 'eft.approve',
        idempotencyKey: publicId,
        descriptionCode: 'wallet_topup_eft',
        createdByUserId: actorUserId,
        entries: [
          { accountId: platformCash, direction: 'debit', amountKurus: request.amount_kurus },
          { accountId: userWallet, direction: 'credit', amountKurus: request.amount_kurus },
        ],
      });
      await sql`
        update bank_transfer_requests
        set status = 'approved', reviewed_by_user_id = ${actorUserId}, reviewed_at = now(),
            ledger_transaction_id = ${ledgerTx.id}, updated_at = now()
        where id = ${request.id}
      `;
      await this.audit(sql, actorUserId, 'eft.approve', publicId, {});
    });
  }

  async rejectEft(actorUserId: string, publicId: string, reason: string) {
    await this.assertFinanceAdmin(actorUserId);
    await this.database.sql.begin(async (sql) => {
      const updated = await sql`
        update bank_transfer_requests
        set status = 'rejected', reviewed_by_user_id = ${actorUserId}, reviewed_at = now(),
            rejection_reason = ${reason}, updated_at = now()
        where public_id = ${publicId} and status = 'pending'
      `;
      if (updated.count === 0)
        throwError('EFT_REQUEST_NOT_PENDING', 'EFT request is not pending', 400);
      await this.audit(sql, actorUserId, 'eft.reject', publicId, {});
    });
  }

  async providers(actorUserId: string) {
    await this.assertFinanceAdmin(actorUserId);
    await this.ensureProviderRows();
    const rows = await this.database.sql<
      {
        provider: PaymentProvider;
        enabled: boolean;
        environment: 'test' | 'live';
        encrypted_credentials: string;
        credential_version: number;
        updated_at: Date | string;
      }[]
    >`
      select provider, enabled, environment, encrypted_credentials, credential_version, updated_at
      from payment_provider_configs
      order by provider asc
    `;
    return {
      providers: rows.map((row) => ({
        provider: row.provider,
        enabled: row.enabled,
        environment: row.environment,
        credentialVersion: row.credential_version,
        credentialsMasked:
          row.provider === 'iyzico'
            ? Boolean(this.env.IYZICO_API_KEY && this.env.IYZICO_SECRET_KEY)
            : row.encrypted_credentials.length > 0,
        updatedAt: iso(row.updated_at),
      })),
    };
  }

  async updateProvider(
    actorUserId: string,
    provider: PaymentProvider,
    input: UpdateProviderConfig,
  ) {
    await this.assertFinanceAdmin(actorUserId);
    if (provider === 'shopier')
      throwError('SHOPIER_SETTINGS_REQUIRED', 'Use the Shopier settings panel', 400);
    if (provider === 'iyzico' && input.credentials) {
      throwError(
        'IYZICO_CREDENTIALS_ENV_ONLY',
        'iyzico credentials must be configured through server environment variables',
      );
    }
    const encrypted = input.credentials ? this.encryptCredentials(input.credentials) : null;
    await this.database.sql.begin(async (sql) => {
      await sql`
        insert into payment_provider_configs (
          provider, enabled, environment, encrypted_credentials, credential_version, updated_by_user_id, updated_at
        )
        values (
          ${provider}, ${input.enabled ?? false}, ${input.environment ?? 'test'}, ${encrypted ?? ''},
          ${encrypted ? 1 : 0}, ${actorUserId}, now()
        )
        on conflict (provider) do update
        set enabled = coalesce(${input.enabled ?? null}, payment_provider_configs.enabled),
            environment = coalesce(${input.environment ?? null}, payment_provider_configs.environment),
            encrypted_credentials = coalesce(${encrypted}, payment_provider_configs.encrypted_credentials),
            credential_version = payment_provider_configs.credential_version + ${encrypted ? 1 : 0},
            updated_by_user_id = ${actorUserId},
            updated_at = now()
      `;
      await this.audit(sql, actorUserId, 'provider.update', provider, {
        provider,
        credentialsRotated: Boolean(encrypted),
      });
    });
    return this.providers(actorUserId);
  }

  async createPaymentIntent(userId: string, input: CreatePaymentIntent, buyerIp?: string) {
    if (input.purpose === 'wallet_topup')
      throwError('TL_WALLET_RETIRED', 'TL wallet is no longer available', 410);
    if (isDirectPurchasePurpose(input.purpose)) {
      throwError(
        'DIRECT_PURCHASE_ENDPOINT_REQUIRED',
        'Direct purchases must use the /purchases endpoint',
      );
    }
    if (input.provider === 'shopier')
      throwError('SHOPIER_CHECKOUT_REQUIRED', 'Use the Shopier checkout', 400);
    const amount = normalizeKurus(input.amountKurus);
    const config = await this.providerConfig(input.provider);
    if (!config.enabled)
      throwError('PAYMENT_PROVIDER_DISABLED', 'Payment provider is disabled', 400);
    const iyzicoBuyer =
      input.provider === 'iyzico' ? await this.iyzicoBuyer(userId, input, buyerIp) : null;
    const row = await this.database.sql.begin(async (sql) => {
      const obligation =
        input.purpose === 'auction_obligation' && input.auctionPaymentObligationPublicId
          ? (
              await sql<
                { id: string; amount_due_kurus: string; organization_profile_id: string }[]
              >`
                select id, amount_due_kurus::text, organization_profile_id
                from auction_payment_obligations
                where public_id = ${input.auctionPaymentObligationPublicId} and status = 'pending'
                  and exists (
                    select 1
                    from organization_profiles op
                    join organization_memberships om on om.organization_id = op.organization_id
                      and (om.profile_id is null or om.profile_id = op.id)
                    where op.id = auction_payment_obligations.organization_profile_id
                      and om.user_id = ${userId} and om.status = 'active'
                      and om.role in ('owner', 'admin')
                  )
                limit 1
              `
            )[0]
          : null;
      if (input.purpose === 'auction_obligation' && !obligation) {
        throwError(
          'AUCTION_PAYMENT_OBLIGATION_NOT_FOUND',
          'Auction payment obligation not found',
          404,
        );
      }
      if (obligation && obligation.amount_due_kurus !== amount) {
        throwError('PAYMENT_AMOUNT_MISMATCH', 'Payment amount does not match obligation');
      }
      const existing = (
        await sql<
          {
            public_id: string;
            provider_reference: string | null;
            redirect_url: string | null;
            amount_kurus: string;
            status: string;
            created_at: Date | string;
            is_new: boolean;
          }[]
        >`
          select public_id, provider_reference, redirect_url, amount_kurus::text, status, created_at,
                 false as is_new
          from payment_intents
          where user_id is not distinct from ${userId}
            and provider = ${input.provider}
            and purpose = ${input.purpose}
            and idempotency_key = ${input.idempotencyKey}
          limit 1
        `
      )[0];
      if (existing) {
        if (existing.amount_kurus !== amount) {
          throwError(
            'IDEMPOTENCY_PAYLOAD_MISMATCH',
            'Idempotency key reused with different amount',
          );
        }
        return existing;
      }
      const created = (
        await sql<
          {
            public_id: string;
            provider_reference: string | null;
            redirect_url: string | null;
            amount_kurus: string;
            status: string;
            created_at: Date | string;
            is_new: boolean;
          }[]
        >`
          insert into payment_intents (
            user_id, organization_profile_id, auction_payment_obligation_id, provider, purpose,
            amount_kurus, status, idempotency_key
          )
          values (
            ${userId}, ${obligation?.organization_profile_id ?? null}, ${obligation?.id ?? null},
            ${input.provider}, ${input.purpose}, ${amount},
            ${input.provider === 'iyzico' ? 'created' : 'pending'}, ${input.idempotencyKey}
          )
          returning public_id, provider_reference, redirect_url, amount_kurus::text, status,
                    created_at, true as is_new
        `
      )[0];
      if (!created)
        throwError('PAYMENT_INTENT_CREATE_FAILED', 'Payment intent could not be created');
      if (input.provider === 'iyzico') return created;
      const providerReference = created.public_id;
      await sql`
        update payment_intents
        set provider_reference = ${providerReference}, updated_at = now()
        where public_id = ${created.public_id}
      `;
      return { ...created, provider_reference: providerReference };
    });
    if (input.provider === 'iyzico') {
      if (!row.is_new) {
        if (!row.provider_reference || !row.redirect_url) {
          throwError(
            'PAYMENT_INITIALIZATION_IN_PROGRESS',
            'Payment initialization is in progress',
            409,
          );
        }
        return paymentIntentDto(row, input.provider, input.purpose);
      }
      if (!iyzicoBuyer) {
        throwError('IYZICO_BUYER_DATA_INCOMPLETE', 'iyzico buyer data is incomplete');
      }
      let initialized: { token: string; paymentPageUrl: string };
      try {
        initialized = await this.iyzico.initialize({
          intentPublicId: row.public_id,
          amountKurus: amount,
          callbackUrl: `${this.env.APP_ORIGIN}/api/v1/payments/callbacks/iyzico`,
          buyer: iyzicoBuyer,
          environment: config.environment,
        });
      } catch (error) {
        this.rethrowIyzico(error);
      }
      const updated = (
        await this.database.sql<
          {
            public_id: string;
            provider_reference: string;
            redirect_url: string;
            amount_kurus: string;
            status: string;
            created_at: Date | string;
          }[]
        >`
          update payment_intents
          set provider_reference = ${initialized.token}, redirect_url = ${initialized.paymentPageUrl},
              status = 'pending', updated_at = now()
          where public_id = ${row.public_id} and provider = 'iyzico' and status = 'created'
          returning public_id, provider_reference, redirect_url, amount_kurus::text, status, created_at
        `
      )[0];
      if (!updated) {
        throwError('PAYMENT_INTENT_INITIALIZE_FAILED', 'Payment intent could not be initialized');
      }
      return paymentIntentDto(updated, input.provider, input.purpose);
    }
    const adapter = adapterFor(input.provider);
    const providerPayment = adapter.createPayment({
      intentPublicId: row.public_id,
      amountKurus: amount,
      providerReference: row.provider_reference ?? row.public_id,
    });
    return {
      publicId: row.public_id,
      provider: input.provider,
      purpose: input.purpose,
      amountKurus: amount,
      currency: 'TRY' as const,
      status: row.status,
      providerReference: providerPayment.providerReference,
      redirectUrl: providerPayment.redirectUrl,
      createdAt: iso(row.created_at),
    };
  }

  async handleWebhook(provider: PaymentProvider, body: Record<string, unknown>) {
    if (provider === 'iyzico') {
      throwError('IYZICO_WEBHOOK_SIGNATURE_REQUIRED', 'iyzico webhook signature is required');
    }
    const config = await this.providerConfig(provider);
    const credentials = this.decryptCredentials(config.encryptedCredentials);
    const adapter = adapterFor(provider);
    const parsed = adapter.parseAndVerifyWebhook({ body, credentials });
    const payloadHash = hashJson(body);
    await this.database.sql.begin(async (sql) => {
      const webhook = (
        await sql<{ id: string; processing_status: string }[]>`
          insert into payment_webhook_events (provider, provider_event_id, payload_hash)
          values (${provider}, ${parsed.providerEventId}, ${payloadHash})
          on conflict (provider, provider_event_id) do nothing
          returning id, processing_status
        `
      )[0];
      if (!webhook) return;
      const intent = (
        await sql<
          {
            id: string;
            user_id: string | null;
            amount_kurus: string;
            status: string;
            purpose: string;
            auction_payment_obligation_id: string | null;
          }[]
        >`
          select id, user_id, amount_kurus::text, status, purpose, auction_payment_obligation_id
          from payment_intents
          where provider = ${provider} and provider_reference = ${parsed.providerReference}
          for update
        `
      )[0];
      if (!intent) throwError('PAYMENT_INTENT_NOT_FOUND', 'Payment intent not found', 404);
      if (intent.amount_kurus !== parsed.amountKurus)
        throwError('WEBHOOK_AMOUNT_MISMATCH', 'Payment amount mismatch');
      if (parsed.currency !== 'TRY')
        throwError('WEBHOOK_CURRENCY_MISMATCH', 'Payment currency mismatch');
      if (intent.status === 'succeeded') {
        await sql`
          update payment_webhook_events
          set processing_status = 'duplicate', processed_at = now()
          where id = ${webhook.id}
        `;
        return;
      }
      if (parsed.status !== 'succeeded') {
        if (parsed.status === 'failed') {
          await sql`update payment_intents set status = 'failed', updated_at = now() where id = ${intent.id}`;
        }
        await sql`
          update payment_webhook_events
          set processing_status = 'processed', processed_at = now()
          where id = ${webhook.id}
        `;
        return;
      }
      const cashAccount = await this.ledger.ensurePlatformAccount(
        sql,
        provider === 'paytr' ? 'platform_cash_paytr' : 'platform_cash_shopier',
      );
      if (intent.purpose === 'wallet_topup')
        throwError('TL_WALLET_RETIRED', 'Legacy top-up requires financial review.', 409);
      if (isDirectPurchasePurpose(intent.purpose))
        throwError(
          'DIRECT_PURCHASE_ENDPOINT_REQUIRED',
          'Direct purchases must be settled through the direct purchase flow',
          409,
        );
      const targetAccount =
        intent.purpose === 'wallet_topup'
          ? await this.ledger.ensureUserWalletAccount(sql, intent.user_id ?? '')
          : await this.ledger.ensurePlatformAccount(sql, 'platform_revenue');
      const ledgerTx = await this.ledger.postInTransaction(sql, {
        transactionType:
          intent.purpose === 'wallet_topup' ? 'provider_wallet_topup' : 'auction_provider_payment',
        correlationId: parsed.providerReference,
        idempotencyActorId: intent.user_id,
        idempotencyOperation: 'payment.webhook.success',
        idempotencyKey: parsed.providerEventId,
        descriptionCode:
          intent.purpose === 'wallet_topup' ? 'wallet_topup_provider' : 'auction_payment_provider',
        createdByUserId: null,
        entries: [
          { accountId: cashAccount, direction: 'debit', amountKurus: parsed.amountKurus },
          { accountId: targetAccount, direction: 'credit', amountKurus: parsed.amountKurus },
        ],
      });
      await sql`
        update payment_intents
        set status = 'succeeded', ledger_transaction_id = ${ledgerTx.id}, updated_at = now()
        where id = ${intent.id}
      `;
      if (intent.purpose === 'auction_obligation' && intent.auction_payment_obligation_id) {
        const obligation = (
          await sql<{ auction_id: string }[]>`
            select auction_id from auction_payment_obligations
            where id = ${intent.auction_payment_obligation_id} and status = 'pending'
            for update
          `
        )[0];
        if (obligation) {
          await sql`
            update auction_payment_obligations
            set status = 'confirmed', confirmation_method = 'online_provider', confirmed_at = now(),
                ledger_transaction_id = ${ledgerTx.id}, updated_at = now()
            where id = ${intent.auction_payment_obligation_id}
          `;
          await finalizePaidOfficialHost(sql, {
            auctionId: obligation.auction_id,
            obligationId: intent.auction_payment_obligation_id,
            ledgerTransactionId: ledgerTx.id,
          });
          await sql`
            update event_auctions
            set status = 'awarded', awarded_at = now(), updated_at = now()
            where id = ${obligation.auction_id}
          `;
          await sql`
            insert into auction_status_history (auction_id, from_status, to_status, actor_user_id, reason)
            values (${obligation.auction_id}, 'payment_pending', 'awarded', null, 'provider_payment_confirmed')
          `;
        }
      }
      await sql`
        update payment_webhook_events
        set processing_status = 'processed', processed_at = now()
        where provider = ${provider} and provider_event_id = ${parsed.providerEventId}
      `;
    });
  }

  async handleIyzicoCallback(token: string) {
    const intent = await this.iyzicoIntent(token);
    const config = await this.providerConfig('iyzico');
    let verified: IyzicoVerifiedPayment;
    try {
      verified = await this.iyzico.retrieve({
        token,
        intentPublicId: intent.public_id,
        ...(intent.purpose !== 'wallet_topup' ? { basketId: `purchase:${intent.public_id}` } : {}),
        environment: config.environment,
      });
    } catch (error) {
      this.rethrowIyzico(error);
    }
    return {
      publicId: intent.public_id,
      status: await this.settleIyzicoPayment(verified),
    };
  }

  iyzicoReturnUrl(publicId: string): string {
    const returnUrl = new URL('/satin-al/sonuc', this.env.APP_ORIGIN);
    returnUrl.searchParams.set('paymentIntent', publicId);
    return returnUrl.toString();
  }

  async handleIyzicoWebhook(
    body: Record<string, unknown>,
    signature: string | undefined,
  ): Promise<void> {
    try {
      this.iyzico.verifyWebhookSignatureV3(body, signature);
    } catch (error) {
      this.rethrowIyzico(error);
    }
    const reference = this.iyzico.webhookReference(body);
    const intent = await this.iyzicoIntent(reference.token);
    if (intent.public_id !== reference.conversationId) {
      throwError(
        'IYZICO_CONVERSATION_MISMATCH',
        'iyzico conversation does not match payment intent',
      );
    }
    const config = await this.providerConfig('iyzico');
    let verified: IyzicoVerifiedPayment;
    try {
      verified = await this.iyzico.retrieve({
        token: reference.token,
        intentPublicId: intent.public_id,
        ...(intent.purpose !== 'wallet_topup' ? { basketId: `purchase:${intent.public_id}` } : {}),
        environment: config.environment,
      });
    } catch (error) {
      this.rethrowIyzico(error);
    }
    if (verified.status === 'pending') {
      throwError(
        'IYZICO_PAYMENT_PENDING',
        'iyzico payment is awaiting authoritative confirmation',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const payloadHash = hashJson(body);
    await this.database.sql.begin(async (sql) => {
      const webhook = (
        await sql<{ id: string }[]>`
          insert into payment_webhook_events (provider, provider_event_id, payload_hash)
          values ('iyzico', ${reference.eventId}, ${payloadHash})
          on conflict (provider, provider_event_id) do nothing
          returning id
        `
      )[0];
      if (!webhook) return;
      const status = await this.settleIyzicoPaymentInTransaction(sql, verified);
      await sql`
        update payment_webhook_events
        set processing_status = ${status === 'duplicate' ? 'duplicate' : 'processed'}, processed_at = now()
        where id = ${webhook.id}
      `;
    });
  }

  async adminTransaction(actorUserId: string, publicId: string) {
    await this.assertFinanceAdmin(actorUserId);
    const tx = (
      await this.database.sql<
        {
          public_id: string;
          transaction_type: string;
          status: 'posted' | 'reversed';
          correlation_id: string;
          description_code: string;
          created_at: Date | string;
        }[]
      >`
        select public_id, transaction_type, status, correlation_id, description_code, created_at
        from ledger_transactions
        where public_id = ${publicId}
        limit 1
      `
    )[0];
    if (!tx) throwError('LEDGER_TRANSACTION_NOT_FOUND', 'Ledger transaction not found', 404);
    const entries = await this.database.sql<
      {
        account_public_id: string;
        owner_type: 'platform' | 'user' | 'organization_profile';
        account_type: string;
        direction: 'debit' | 'credit';
        amount_kurus: string;
      }[]
    >`
      select la.public_id as account_public_id, la.owner_type, la.account_type, le.direction,
             le.amount_kurus::text
      from ledger_entries le
      join ledger_accounts la on la.id = le.account_id
      join ledger_transactions lt on lt.id = le.transaction_id
      where lt.public_id = ${publicId}
      order by le.created_at asc
    `;
    return {
      publicId: tx.public_id,
      transactionType: tx.transaction_type,
      status: tx.status,
      correlationId: tx.correlation_id,
      descriptionCode: tx.description_code,
      createdAt: iso(tx.created_at),
      entries: entries.map((entry) => ({
        accountPublicId: entry.account_public_id,
        ownerType: entry.owner_type,
        accountType: entry.account_type,
        direction: entry.direction,
        amountKurus: entry.amount_kurus,
      })),
    };
  }

  private async transactionsForAccount(accountId: string, input: FinanceCursorQuery) {
    const rows = await this.database.sql<
      {
        public_id: string;
        transaction_type: string;
        description_code: string;
        direction: 'debit' | 'credit';
        amount_kurus: string;
        created_at: Date | string;
      }[]
    >`
      select lt.public_id, lt.transaction_type, lt.description_code, le.direction,
             le.amount_kurus::text, lt.created_at
      from ledger_entries le
      join ledger_transactions lt on lt.id = le.transaction_id
      where le.account_id = ${accountId}
        and (${input.cursor ?? null}::uuid is null or lt.public_id < ${input.cursor ?? null}::uuid)
      order by lt.created_at desc, lt.public_id desc
      limit ${input.limit}
    `;
    return {
      transactions: rows.map((row) => ({
        publicId: row.public_id,
        transactionType: row.transaction_type,
        descriptionCode: row.description_code,
        amountKurus: row.amount_kurus,
        direction: row.direction === 'credit' ? ('in' as const) : ('out' as const),
        createdAt: iso(row.created_at),
      })),
      nextCursor: next(rows, input.limit),
    };
  }

  private async balance(accountId: string): Promise<string> {
    const row = (
      await this.database.sql<{ balance_kurus: string }[]>`
        select coalesce(balance_kurus, 0)::text as balance_kurus
        from wallet_balance_snapshots
        where account_id = ${accountId}
        limit 1
      `
    )[0];
    return row?.balance_kurus ?? '0';
  }

  private async requireOwnedProfile(userId: string, publicId: string): Promise<{ id: string }> {
    const row = (
      await this.database.sql<{ id: string }[]>`
        select op.id
        from organization_profiles op
        join organizations o on o.id = op.organization_id
        join organization_memberships om on om.organization_id = op.organization_id
          and om.user_id = ${userId} and om.status = 'active' and om.role in ('owner','admin')
          and (om.profile_id is null or om.profile_id = op.id)
        where (op.public_id = ${publicId} or o.public_id = ${publicId}) and op.status = 'active'
        order by op.created_at asc
        limit 1
      `
    )[0];
    if (!row) throwError('ORGANIZATION_WALLET_NOT_FOUND', 'Organization wallet not found', 404);
    return row;
  }

  private async iyzicoBuyer(
    userId: string,
    input: Pick<CreatePaymentIntent, 'iyzicoBuyer'>,
    buyerIp?: string,
  ): Promise<IyzicoBuyer> {
    const supplement = input.iyzicoBuyer;
    if (!supplement) {
      throwError('IYZICO_BUYER_DATA_INCOMPLETE', 'iyzico buyer data is incomplete');
    }
    const row = (
      await this.database.sql<
        {
          email: string;
          first_name: string;
          last_name: string;
          created_at: Date | string;
          last_login_at: Date | string | null;
          city: string | null;
        }[]
      >`
        select u.email, up.first_name, up.last_name, u.created_at, u.last_login_at,
               p.name as city
        from users u
        join user_profiles up on up.user_id = u.id
        left join user_locations ul on ul.user_id = u.id and ul.is_active = true
        left join provinces p on p.id = ul.province_id
        where u.id = ${userId} and u.status = 'active'
        limit 1
      `
    )[0];
    if (!row || !row.city) {
      throwError('IYZICO_BUYER_DATA_INCOMPLETE', 'iyzico buyer profile or city is incomplete');
    }
    return {
      id: userId,
      name: row.first_name,
      surname: row.last_name,
      identityNumber: supplement.identityNumber,
      email: row.email,
      gsmNumber: supplement.gsmNumber,
      registrationDate: iyzicoDate(row.created_at),
      ...(row.last_login_at ? { lastLoginDate: iyzicoDate(row.last_login_at) } : {}),
      registrationAddress: supplement.registrationAddress,
      city: row.city,
      country: 'Turkey',
      ip: normalizeBuyerIp(buyerIp),
    };
  }

  private async iyzicoIntent(token: string): Promise<{ public_id: string; purpose: string }> {
    const row = (
      await this.database.sql<{ public_id: string; purpose: string }[]>`
        select public_id, purpose
        from payment_intents
        where provider = 'iyzico' and provider_reference = ${token}
        limit 1
      `
    )[0];
    if (!row) throwError('PAYMENT_INTENT_NOT_FOUND', 'Payment intent not found', 404);
    return row;
  }

  private async settleIyzicoPayment(
    verified: IyzicoVerifiedPayment,
  ): Promise<'succeeded' | 'failed' | 'pending' | 'duplicate'> {
    return this.database.sql.begin((sql) => this.settleIyzicoPaymentInTransaction(sql, verified));
  }

  private async settleIyzicoPaymentInTransaction(
    sql: Query,
    verified: IyzicoVerifiedPayment,
  ): Promise<'succeeded' | 'failed' | 'pending' | 'duplicate'> {
    if (verified.basketId.startsWith('purchase:')) {
      return new DirectPurchasesService(this.database, this.env, this.ledger, this.iyzico).settle(
        sql,
        verified,
      );
    }
    const intent = (
      await sql<
        {
          id: string;
          public_id: string;
          user_id: string | null;
          amount_kurus: string;
          currency: string;
          status: string;
          purpose: string;
        }[]
      >`
        select id, public_id, user_id, amount_kurus::text, currency, status, purpose
        from payment_intents
        where provider = 'iyzico' and provider_reference = ${verified.providerReference}
        for update
      `
    )[0];
    if (!intent) throwError('PAYMENT_INTENT_NOT_FOUND', 'Payment intent not found', 404);
    if (
      intent.public_id !== verified.conversationId ||
      verified.basketId !== `wallet-topup:${intent.public_id}`
    ) {
      throwError('IYZICO_PAYMENT_REFERENCE_MISMATCH', 'iyzico payment reference mismatch');
    }
    if (intent.status === 'succeeded') return 'duplicate';
    if (intent.purpose === 'wallet_topup')
      throwError(
        'TL_WALLET_RETIRED',
        'Legacy top-up requires financial review; no spendable balance can be created.',
        409,
      );
    if (verified.status === 'pending') return 'pending';
    if (verified.status !== 'succeeded') {
      await sql`
        update payment_intents set status = 'failed', updated_at = now()
        where id = ${intent.id} and status <> 'succeeded'
      `;
      return 'failed';
    }
    if (intent.purpose !== 'wallet_topup' || !intent.user_id) {
      throwError('IYZICO_WALLET_INTENT_INVALID', 'iyzico wallet payment intent is invalid');
    }
    if (intent.currency !== 'TRY' || verified.currency !== 'TRY') {
      throwError('WEBHOOK_CURRENCY_MISMATCH', 'Payment currency mismatch');
    }
    if (intent.amount_kurus !== verified.amountKurus) {
      throwError('WEBHOOK_AMOUNT_MISMATCH', 'Payment amount mismatch');
    }
    if (!verified.paymentId) {
      throwError('IYZICO_PAYMENT_ID_MISSING', 'iyzico payment id is missing');
    }
    const cashAccount = await this.ledger.ensurePlatformAccount(sql, 'payment_provider_clearing');
    const userWallet = await this.ledger.ensureUserWalletAccount(sql, intent.user_id);
    const ledgerTx = await this.ledger.postInTransaction(sql, {
      transactionType: 'provider_wallet_topup',
      correlationId: intent.public_id,
      idempotencyActorId: intent.user_id,
      idempotencyOperation: 'payment.iyzico.success',
      idempotencyKey: verified.paymentId,
      descriptionCode: 'wallet_topup_provider',
      createdByUserId: null,
      entries: [
        { accountId: cashAccount, direction: 'debit', amountKurus: intent.amount_kurus },
        { accountId: userWallet, direction: 'credit', amountKurus: intent.amount_kurus },
      ],
    });
    await sql`
      update payment_intents
      set status = 'succeeded', ledger_transaction_id = ${ledgerTx.id}, updated_at = now()
      where id = ${intent.id}
    `;
    return 'succeeded';
  }

  private rethrowIyzico(error: unknown): never {
    if (error instanceof IyzicoProviderError) {
      const unavailable = ['IYZICO_CONFIG_MISSING', 'IYZICO_UNAVAILABLE'].includes(error.code);
      throwError(
        error.code,
        unavailable
          ? 'iyzico payment service is not configured or available'
          : 'iyzico payment verification failed',
        unavailable ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.BAD_REQUEST,
      );
    }
    throw error;
  }

  async assertFinanceAdmin(userId: string): Promise<void> {
    const row = (
      await this.database.sql<{ id: string }[]>`
        select id from platform_role_assignments
        where user_id = ${userId} and role = 'super_admin' and active = true and revoked_at is null
        limit 1
      `
    )[0];
    if (!row) throwError('FINANCE_ADMIN_REQUIRED', 'Finance admin required', 403);
  }

  private async providerConfig(provider: PaymentProvider) {
    await this.ensureProviderRows();
    const row = (
      await this.database.sql<
        { enabled: boolean; environment: 'test' | 'live'; encrypted_credentials: string }[]
      >`
        select enabled, environment, encrypted_credentials
        from payment_provider_configs
        where provider = ${provider}
        limit 1
      `
    )[0];
    if (!row) throwError('PAYMENT_PROVIDER_NOT_FOUND', 'Payment provider not found', 404);
    return {
      enabled: row.enabled,
      environment: row.environment,
      encryptedCredentials: row.encrypted_credentials,
    };
  }

  private async ensureProviderRows(): Promise<void> {
    await this.database.sql`
      insert into payment_provider_configs (provider, enabled, environment)
      values ('paytr', false, 'test'), ('shopier', false, 'test'), ('iyzico', false, 'test')
      on conflict (provider) do nothing
    `;
  }

  encryptCredentials(credentials: Record<string, string>): string {
    const iv = randomBytes(12);
    const key = createHash('sha256').update(this.env.FINANCE_ENCRYPTION_KEY).digest();
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(credentials), 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
  }

  decryptCredentials(value: string): ProviderCredentials {
    if (!value) return {};
    const [version, iv, tag, ciphertext] = value.split(':');
    if (version !== 'v1' || !iv || !tag || !ciphertext)
      throw new Error('INVALID_CREDENTIAL_FORMAT');
    const key = createHash('sha256').update(this.env.FINANCE_ENCRYPTION_KEY).digest();
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return JSON.parse(
      Buffer.concat([
        decipher.update(Buffer.from(ciphertext, 'base64')),
        decipher.final(),
      ]).toString('utf8'),
    ) as ProviderCredentials;
  }

  async audit(
    sql: Query,
    actorUserId: string,
    action: string,
    targetPublicId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await sql`
      insert into finance_admin_audit_events (actor_user_id, action, target_public_id, metadata)
      values (${actorUserId}, ${action}, ${targetPublicId}, ${JSON.stringify(metadata)}::jsonb)
    `;
  }
}

function paymentIntentDto(
  row: {
    public_id: string;
    provider_reference: string | null;
    redirect_url: string | null;
    amount_kurus: string;
    status: string;
    created_at: Date | string;
  },
  provider: PaymentProvider,
  purpose: CreatePaymentIntent['purpose'],
) {
  return {
    publicId: row.public_id,
    provider,
    purpose,
    amountKurus: row.amount_kurus,
    currency: 'TRY' as const,
    status: row.status,
    providerReference: row.provider_reference,
    redirectUrl: row.redirect_url,
    createdAt: iso(row.created_at),
  };
}

function iyzicoDate(value: Date | string): string {
  return new Date(value).toISOString().slice(0, 19).replace('T', ' ');
}

function normalizeKurus(value: string | number): string {
  const text = typeof value === 'number' ? String(value) : value;
  if (!/^[1-9][0-9]*$/.test(text))
    throwError('INVALID_AMOUNT_KURUS', 'Amount must be positive integer kurus');
  return text;
}

function normalizeBuyerIp(value: string | undefined): string {
  const normalized = value?.startsWith('::ffff:') ? value.slice(7) : value;
  if (!normalized || isIP(normalized) === 0) {
    throwError('IYZICO_BUYER_IP_MISSING', 'Trusted buyer IP is unavailable');
  }
  return normalized;
}

function hashJson(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function bankRequest(row: {
  public_id: string;
  amount_kurus: string;
  reference_code: string;
  status: string;
  reviewed_at: Date | string | null;
  rejection_reason: string | null;
  created_at: Date | string;
}) {
  return {
    publicId: row.public_id,
    amountKurus: row.amount_kurus,
    referenceCode: row.reference_code,
    status: row.status,
    reviewedAt: row.reviewed_at ? iso(row.reviewed_at) : null,
    rejectionReason: row.rejection_reason,
    createdAt: iso(row.created_at),
  };
}

function next<T extends { public_id: string }>(rows: T[], limit: number): string | null {
  return rows.length === limit ? (rows[rows.length - 1]?.public_id ?? null) : null;
}

function iso(value: Date | string): string {
  return new Date(value).toISOString();
}

function throwError(code: string, message: string, status = HttpStatus.BAD_REQUEST): never {
  throw new HttpException({ code, message }, status);
}

function isDirectPurchasePurpose(purpose: string): boolean {
  return (
    purpose === 'premium_purchase' ||
    purpose === 'participation_purchase' ||
    purpose === 'ad_purchase'
  );
}
