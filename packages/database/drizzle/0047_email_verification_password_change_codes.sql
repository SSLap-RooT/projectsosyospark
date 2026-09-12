CREATE TABLE "email_verification_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "token_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  CONSTRAINT "email_verification_tokens_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "email_verification_tokens_expiry_chk"
    CHECK ("expires_at" > "created_at")
);

CREATE UNIQUE INDEX "email_verification_tokens_token_hash_uidx"
  ON "email_verification_tokens" ("token_hash");

CREATE INDEX "email_verification_tokens_user_active_idx"
  ON "email_verification_tokens" ("user_id", "expires_at")
  WHERE "used_at" IS NULL AND "revoked_at" IS NULL;

CREATE INDEX "email_verification_tokens_expires_at_idx"
  ON "email_verification_tokens" ("expires_at");

CREATE TABLE "password_change_codes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "code_digest" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "failed_attempts" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "password_change_codes_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "password_change_codes_expiry_chk"
    CHECK ("expires_at" > "created_at"),
  CONSTRAINT "password_change_codes_failed_attempts_chk"
    CHECK ("failed_attempts" >= 0 AND "failed_attempts" <= 5)
);

CREATE INDEX "password_change_codes_user_active_idx"
  ON "password_change_codes" ("user_id", "expires_at")
  WHERE "used_at" IS NULL AND "revoked_at" IS NULL;

CREATE INDEX "password_change_codes_expires_at_idx"
  ON "password_change_codes" ("expires_at");
