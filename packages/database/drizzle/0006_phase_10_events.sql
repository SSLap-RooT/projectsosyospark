CREATE TYPE "event_organizer_type" AS ENUM ('user', 'group', 'platform_admin');
CREATE TYPE "event_scope" AS ENUM ('province', 'district');
CREATE TYPE "event_status" AS ENUM (
  'draft',
  'pending_approval',
  'published',
  'rejected',
  'changes_requested',
  'cancelled',
  'completed',
  'suspended'
);
CREATE TYPE "event_participation_status" AS ENUM (
  'confirmed',
  'waitlisted',
  'cancelled_by_organizer',
  'cancelled_by_admin',
  'checked_in'
);

CREATE TABLE "event_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name_key" varchar(120) NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "event_categories_slug_url_safe_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE UNIQUE INDEX "event_categories_slug_uidx" ON "event_categories" ("slug");
CREATE INDEX "event_categories_active_position_idx" ON "event_categories" ("active", "position");

CREATE TABLE "events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(140) NOT NULL,
  "title" varchar(160) NOT NULL,
  "description" varchar(2000) NOT NULL,
  "category_id" uuid NOT NULL REFERENCES "event_categories"("id") ON DELETE restrict,
  "organizer_type" "event_organizer_type" NOT NULL,
  "organizer_user_id" uuid REFERENCES "users"("id") ON DELETE restrict,
  "organizer_group_id" uuid REFERENCES "groups"("id") ON DELETE restrict,
  "province_id" uuid NOT NULL REFERENCES "provinces"("id") ON DELETE restrict,
  "district_id" uuid REFERENCES "districts"("id") ON DELETE restrict,
  "scope" "event_scope" NOT NULL,
  "status" "event_status" DEFAULT 'draft' NOT NULL,
  "is_free" boolean DEFAULT true NOT NULL,
  "capacity" integer NOT NULL,
  "confirmed_count" integer DEFAULT 0 NOT NULL,
  "waitlist_count" integer DEFAULT 0 NOT NULL,
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone NOT NULL,
  "registration_deadline" timestamp with time zone NOT NULL,
  "venue_name" varchar(160) NOT NULL,
  "address_text" varchar(500),
  "maps_url" varchar(500),
  "public_participant_list" boolean DEFAULT false NOT NULL,
  "rejection_reason" varchar(1000),
  "submitted_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "approved_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "cancelled_at" timestamp with time zone,
  "cancellation_reason" varchar(1000),
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "events_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "events_slug_uidx" UNIQUE ("slug"),
  CONSTRAINT "events_slug_url_safe_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT "events_time_order_chk" CHECK ("ends_at" > "starts_at"),
  CONSTRAINT "events_registration_deadline_chk" CHECK ("registration_deadline" <= "starts_at"),
  CONSTRAINT "events_capacity_positive_chk" CHECK ("capacity" > 0),
  CONSTRAINT "events_counts_nonnegative_chk" CHECK ("confirmed_count" >= 0 AND "waitlist_count" >= 0),
  CONSTRAINT "events_free_only_chk" CHECK ("is_free" = true),
  CONSTRAINT "events_scope_district_consistency_chk" CHECK (
    ("scope" = 'province' AND "district_id" IS NULL)
    OR ("scope" = 'district' AND "district_id" IS NOT NULL)
  ),
  CONSTRAINT "events_organizer_consistency_chk" CHECK (
    ("organizer_type" = 'user' AND "organizer_user_id" IS NOT NULL AND "organizer_group_id" IS NULL)
    OR ("organizer_type" = 'group' AND "organizer_user_id" IS NULL AND "organizer_group_id" IS NOT NULL)
    OR ("organizer_type" = 'platform_admin' AND "organizer_user_id" IS NOT NULL AND "organizer_group_id" IS NULL)
  )
);
CREATE INDEX "events_visible_province_idx" ON "events" ("province_id", "status", "starts_at", "public_id");
CREATE INDEX "events_visible_district_idx" ON "events" ("province_id", "district_id", "status", "starts_at", "public_id");
CREATE INDEX "events_organizer_user_idx" ON "events" ("organizer_user_id", "status", "created_at");
CREATE INDEX "events_organizer_group_idx" ON "events" ("organizer_group_id", "status", "created_at");
CREATE INDEX "events_category_idx" ON "events" ("category_id", "status", "starts_at");

CREATE TABLE "event_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE cascade,
  "from_status" "event_status",
  "to_status" "event_status" NOT NULL,
  "actor_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "reason" varchar(1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX "event_status_history_event_created_idx" ON "event_status_history" ("event_id", "created_at");

CREATE TABLE "event_participations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "status" "event_participation_status" NOT NULL,
  "waitlist_position" integer,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  "confirmed_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone,
  "checked_in_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "event_participations_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "event_participations_waitlist_position_chk" CHECK (
    ("status" = 'waitlisted' AND "waitlist_position" IS NOT NULL AND "waitlist_position" > 0)
    OR ("status" <> 'waitlisted' AND "waitlist_position" IS NULL)
  )
);
CREATE UNIQUE INDEX "event_participations_one_active_user_uidx"
  ON "event_participations" ("event_id", "user_id")
  WHERE "status" IN ('confirmed', 'waitlisted', 'checked_in');
CREATE INDEX "event_participations_event_status_idx" ON "event_participations" ("event_id", "status", "joined_at", "public_id");
CREATE INDEX "event_participations_user_status_idx" ON "event_participations" ("user_id", "status", "joined_at");

CREATE TABLE "event_tickets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "participation_id" uuid NOT NULL REFERENCES "event_participations"("id") ON DELETE restrict,
  "token_hash" varchar(128) NOT NULL,
  "issued_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "revoke_reason" varchar(500),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "event_tickets_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "event_tickets_token_hash_uidx" UNIQUE ("token_hash")
);
CREATE UNIQUE INDEX "event_tickets_one_active_participation_uidx"
  ON "event_tickets" ("participation_id")
  WHERE "used_at" IS NULL AND "revoked_at" IS NULL;
CREATE INDEX "event_tickets_owner_idx" ON "event_tickets" ("event_id", "participation_id");

CREATE TABLE "event_check_in_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "opened_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "opened_at" timestamp with time zone DEFAULT now() NOT NULL,
  "closes_at" timestamp with time zone NOT NULL,
  "closed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "event_check_in_sessions_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "event_check_in_sessions_close_order_chk" CHECK ("closes_at" > "opened_at")
);
CREATE INDEX "event_check_in_sessions_event_open_idx" ON "event_check_in_sessions" ("event_id", "closed_at", "closes_at");

CREATE TABLE "event_check_ins" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "participation_id" uuid NOT NULL REFERENCES "event_participations"("id") ON DELETE restrict,
  "ticket_id" uuid NOT NULL REFERENCES "event_tickets"("id") ON DELETE restrict,
  "check_in_session_id" uuid NOT NULL REFERENCES "event_check_in_sessions"("id") ON DELETE restrict,
  "checked_in_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "checked_in_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX "event_check_ins_participation_uidx" ON "event_check_ins" ("participation_id");
CREATE UNIQUE INDEX "event_check_ins_ticket_uidx" ON "event_check_ins" ("ticket_id");
CREATE INDEX "event_check_ins_event_created_idx" ON "event_check_ins" ("event_id", "created_at");

INSERT INTO "event_categories" ("slug", "name_key", "position")
VALUES
  ('community', 'events.categories.community', 10),
  ('sports', 'events.categories.sports', 20),
  ('culture', 'events.categories.culture', 30),
  ('education', 'events.categories.education', 40),
  ('children-and-family', 'events.categories.childrenAndFamily', 50),
  ('volunteering', 'events.categories.volunteering', 60)
ON CONFLICT ("slug") DO UPDATE
SET "name_key" = EXCLUDED."name_key",
    "position" = EXCLUDED."position",
    "active" = true,
    "updated_at" = now();
