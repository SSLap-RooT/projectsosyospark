CREATE TABLE "password_reset_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "token_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  CONSTRAINT "password_reset_tokens_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "password_reset_tokens_expiry_chk"
    CHECK ("expires_at" > "created_at")
);

CREATE UNIQUE INDEX "password_reset_tokens_token_hash_uidx"
  ON "password_reset_tokens" ("token_hash");

CREATE INDEX "password_reset_tokens_user_active_idx"
  ON "password_reset_tokens" ("user_id", "expires_at")
  WHERE "used_at" IS NULL AND "revoked_at" IS NULL;

CREATE INDEX "password_reset_tokens_expires_at_idx"
  ON "password_reset_tokens" ("expires_at");
