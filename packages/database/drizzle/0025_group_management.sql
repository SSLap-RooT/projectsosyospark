ALTER TYPE "group_membership_status" ADD VALUE IF NOT EXISTS 'banned';--> statement-breakpoint

ALTER TABLE "groups"
  ADD COLUMN IF NOT EXISTS "avatar_key" varchar(512),
  ADD COLUMN IF NOT EXISTS "cover_key" varchar(512);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "group_bans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "group_id" uuid NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "banned_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "reason" varchar(1000),
  "expires_at" timestamp with time zone,
  "lifted_at" timestamp with time zone,
  "lifted_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "group_bans_expiry_chk" CHECK ("expires_at" IS NULL OR "expires_at" > "created_at"),
  CONSTRAINT "group_bans_lifted_chk" CHECK (
    ("lifted_at" IS NULL AND "lifted_by_user_id" IS NULL)
    OR ("lifted_at" IS NOT NULL AND "lifted_by_user_id" IS NOT NULL)
  )
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "group_bans_active_uidx"
  ON "group_bans" ("group_id", "user_id")
  WHERE "lifted_at" IS NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "group_bans_group_created_idx"
  ON "group_bans" ("group_id", "created_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "group_moderation_actions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "group_id" uuid NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "actor_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "action" varchar(80) NOT NULL,
  "target_type" varchar(40) NOT NULL,
  "target_ref" varchar(120),
  "reason" varchar(1000),
  "metadata" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "group_moderation_actions_group_created_idx"
  ON "group_moderation_actions" ("group_id", "created_at");
