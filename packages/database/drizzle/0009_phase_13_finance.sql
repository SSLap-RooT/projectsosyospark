CREATE TYPE "ledger_owner_type" AS ENUM ('platform', 'user', 'organization_profile');
CREATE TYPE "ledger_account_type" AS ENUM (
  'platform_cash_eft',
  'platform_cash_paytr',
  'platform_cash_shopier',
  'payment_provider_clearing',
  'user_wallet_liability',
  'business_wallet_liability',
  'business_payable_liability',
  'platform_revenue'
);
CREATE TYPE "ledger_account_status" AS ENUM ('active', 'frozen', 'closed');
CREATE TYPE "ledger_transaction_status" AS ENUM ('posted', 'reversed');
CREATE TYPE "ledger_entry_direction" AS ENUM ('debit', 'credit');
CREATE TYPE "bank_transfer_request_status" AS ENUM (
  'pending',
  'approved',
  'rejected',
  'cancelled'
);
CREATE TYPE "payment_provider" AS ENUM ('paytr', 'shopier');
CREATE TYPE "payment_intent_purpose" AS ENUM ('wallet_topup', 'auction_obligation');
CREATE TYPE "payment_intent_status" AS ENUM (
  'created',
  'pending',
  'succeeded',
  'failed',
  'cancelled',
  'expired'
);
CREATE TYPE "payment_webhook_processing_status" AS ENUM (
  'received',
  'processed',
  'duplicate',
  'failed'
);

CREATE TABLE "ledger_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "owner_type" "ledger_owner_type" NOT NULL,
  "owner_id" uuid,
  "account_type" "ledger_account_type" NOT NULL,
  "currency" varchar(3) DEFAULT 'TRY' NOT NULL,
  "status" "ledger_account_status" DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ledger_accounts_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "ledger_accounts_owner_type_currency_uidx" UNIQUE ("owner_type", "owner_id", "account_type", "currency"),
  CONSTRAINT "ledger_accounts_currency_try_chk" CHECK ("currency" = 'TRY'),
  CONSTRAINT "ledger_accounts_owner_consistency_chk" CHECK (
    ("owner_type" = 'platform' AND "owner_id" IS NULL)
    OR ("owner_type" <> 'platform' AND "owner_id" IS NOT NULL)
  )
);

CREATE TABLE "ledger_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "transaction_type" varchar(80) NOT NULL,
  "status" "ledger_transaction_status" DEFAULT 'posted' NOT NULL,
  "correlation_id" varchar(160) NOT NULL,
  "idempotency_actor_id" uuid,
  "idempotency_operation" varchar(120) NOT NULL,
  "idempotency_key" varchar(180) NOT NULL,
  "request_hash" varchar(128) NOT NULL,
  "description_code" varchar(120) NOT NULL,
  "reversed_transaction_id" uuid REFERENCES "ledger_transactions"("id") ON DELETE restrict,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ledger_transactions_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "ledger_transactions_reversal_not_self_chk" CHECK (
    "reversed_transaction_id" IS NULL OR "reversed_transaction_id" <> "id"
  )
);
CREATE UNIQUE INDEX "ledger_transactions_idempotency_uidx"
  ON "ledger_transactions" ("idempotency_actor_id", "idempotency_operation", "idempotency_key");
CREATE UNIQUE INDEX "ledger_transactions_reversal_once_uidx"
  ON "ledger_transactions" ("reversed_transaction_id")
  WHERE "reversed_transaction_id" IS NOT NULL;
CREATE INDEX "ledger_transactions_created_idx" ON "ledger_transactions" ("created_at", "public_id");

CREATE TABLE "ledger_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transaction_id" uuid NOT NULL REFERENCES "ledger_transactions"("id") ON DELETE restrict,
  "account_id" uuid NOT NULL REFERENCES "ledger_accounts"("id") ON DELETE restrict,
  "direction" "ledger_entry_direction" NOT NULL,
  "amount_kurus" bigint NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ledger_entries_amount_positive_chk" CHECK ("amount_kurus" > 0)
);
CREATE INDEX "ledger_entries_account_created_idx" ON "ledger_entries" ("account_id", "created_at");
CREATE INDEX "ledger_entries_transaction_idx" ON "ledger_entries" ("transaction_id");

CREATE TABLE "wallet_balance_snapshots" (
  "account_id" uuid PRIMARY KEY REFERENCES "ledger_accounts"("id") ON DELETE restrict,
  "balance_kurus" bigint DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "wallet_balance_snapshots_nonnegative_chk" CHECK ("balance_kurus" >= 0)
);

CREATE TABLE "bank_transfer_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "amount_kurus" bigint NOT NULL,
  "reference_code" varchar(40) NOT NULL,
  "status" "bank_transfer_request_status" DEFAULT 'pending' NOT NULL,
  "reviewed_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "reviewed_at" timestamp with time zone,
  "rejection_reason" varchar(1000),
  "ledger_transaction_id" uuid REFERENCES "ledger_transactions"("id") ON DELETE restrict,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "bank_transfer_requests_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "bank_transfer_requests_reference_code_uidx" UNIQUE ("reference_code"),
  CONSTRAINT "bank_transfer_requests_amount_positive_chk" CHECK ("amount_kurus" > 0)
);
CREATE INDEX "bank_transfer_requests_user_created_idx" ON "bank_transfer_requests" ("user_id", "created_at");
CREATE INDEX "bank_transfer_requests_status_created_idx" ON "bank_transfer_requests" ("status", "created_at");

CREATE TABLE "payment_provider_configs" (
  "provider" "payment_provider" PRIMARY KEY NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "environment" varchar(20) DEFAULT 'test' NOT NULL,
  "encrypted_credentials" text DEFAULT '' NOT NULL,
  "credential_version" integer DEFAULT 0 NOT NULL,
  "updated_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "payment_provider_configs_environment_chk" CHECK ("environment" IN ('test','live'))
);

CREATE TABLE "payment_intents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE restrict,
  "organization_profile_id" uuid REFERENCES "organization_profiles"("id") ON DELETE restrict,
  "auction_payment_obligation_id" uuid REFERENCES "auction_payment_obligations"("id") ON DELETE restrict,
  "provider" "payment_provider" NOT NULL,
  "purpose" "payment_intent_purpose" NOT NULL,
  "amount_kurus" bigint NOT NULL,
  "currency" varchar(3) DEFAULT 'TRY' NOT NULL,
  "status" "payment_intent_status" DEFAULT 'created' NOT NULL,
  "provider_reference" varchar(180),
  "ledger_transaction_id" uuid REFERENCES "ledger_transactions"("id") ON DELETE restrict,
  "idempotency_key" varchar(180) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "payment_intents_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "payment_intents_amount_positive_chk" CHECK ("amount_kurus" > 0),
  CONSTRAINT "payment_intents_currency_try_chk" CHECK ("currency" = 'TRY')
);
CREATE UNIQUE INDEX "payment_intents_user_idempotency_uidx"
  ON "payment_intents" ("user_id", "provider", "purpose", "idempotency_key");
CREATE UNIQUE INDEX "payment_intents_provider_reference_uidx"
  ON "payment_intents" ("provider", "provider_reference")
  WHERE "provider_reference" IS NOT NULL;
CREATE INDEX "payment_intents_user_created_idx" ON "payment_intents" ("user_id", "created_at");

CREATE TABLE "payment_webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" "payment_provider" NOT NULL,
  "provider_event_id" varchar(220) NOT NULL,
  "payload_hash" varchar(128) NOT NULL,
  "processing_status" "payment_webhook_processing_status" DEFAULT 'received' NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone,
  "error_code" varchar(120),
  CONSTRAINT "payment_webhook_events_provider_event_uidx" UNIQUE ("provider", "provider_event_id")
);

CREATE TABLE "finance_admin_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "action" varchar(120) NOT NULL,
  "target_public_id" varchar(120),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "auction_payment_obligations"
  ADD COLUMN "ledger_transaction_id" uuid REFERENCES "ledger_transactions"("id") ON DELETE restrict;

INSERT INTO "payment_provider_configs" ("provider", "enabled", "environment")
VALUES ('paytr', false, 'test'), ('shopier', false, 'test')
ON CONFLICT ("provider") DO NOTHING;
