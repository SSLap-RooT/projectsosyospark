CREATE TYPE "auction_status" AS ENUM (
  'draft',
  'open',
  'closed',
  'winner_selected',
  'payment_pending',
  'awarded',
  'payment_defaulted',
  'cancelled',
  'failed'
);
CREATE TYPE "auction_scope" AS ENUM ('province', 'district');
CREATE TYPE "auction_bid_status" AS ENUM (
  'submitted',
  'withdrawn',
  'disqualified',
  'selected',
  'not_selected',
  'payment_defaulted'
);
CREATE TYPE "auction_payment_obligation_status" AS ENUM (
  'pending',
  'confirmed',
  'defaulted',
  'cancelled'
);
CREATE TYPE "auction_payment_confirmation_method" AS ENUM (
  'manual_eft',
  'wallet',
  'online_provider'
);
CREATE TYPE "auction_penalty_type" AS ENUM (
  'payment_default',
  'false_declaration',
  'administrative'
);
CREATE TYPE "auction_penalty_status" AS ENUM ('active', 'resolved', 'cancelled');

ALTER TABLE "organization_profiles"
  ADD COLUMN "max_capacity" integer;
ALTER TABLE "organization_profiles"
  ADD CONSTRAINT "organization_profiles_max_capacity_positive_chk"
  CHECK ("max_capacity" IS NULL OR "max_capacity" > 0);

CREATE TABLE "organization_amenities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(80) NOT NULL,
  "name_key" varchar(160) NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_amenities_slug_uidx" UNIQUE ("slug"),
  CONSTRAINT "organization_amenities_slug_safe_chk" CHECK ("slug" ~ '^[a-z0-9]+(_[a-z0-9]+)*$')
);
CREATE INDEX "organization_amenities_active_idx" ON "organization_amenities" ("active", "position", "slug");

CREATE TABLE "organization_profile_amenities" (
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE cascade,
  "amenity_id" uuid NOT NULL REFERENCES "organization_amenities"("id") ON DELETE restrict,
  "declared_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_profile_amenities_pk" PRIMARY KEY ("organization_profile_id", "amenity_id")
);
CREATE INDEX "organization_profile_amenities_amenity_idx" ON "organization_profile_amenities" ("amenity_id", "organization_profile_id");

CREATE TABLE "event_auctions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "status" "auction_status" DEFAULT 'draft' NOT NULL,
  "province_id" uuid NOT NULL REFERENCES "provinces"("id") ON DELETE restrict,
  "district_id" uuid REFERENCES "districts"("id") ON DELETE restrict,
  "scope" "auction_scope" NOT NULL,
  "minimum_capacity" integer NOT NULL,
  "opens_at" timestamp with time zone NOT NULL,
  "closes_at" timestamp with time zone NOT NULL,
  "payment_window_hours" integer DEFAULT 24 NOT NULL,
  "selected_bid_id" uuid,
  "winner_selected_at" timestamp with time zone,
  "payment_due_at" timestamp with time zone,
  "awarded_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone,
  "cancellation_reason" varchar(1000),
  "created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "event_auctions_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "event_auctions_id_event_uidx" UNIQUE ("id", "event_id"),
  CONSTRAINT "event_auctions_min_capacity_chk" CHECK ("minimum_capacity" > 0),
  CONSTRAINT "event_auctions_time_order_chk" CHECK ("closes_at" > "opens_at"),
  CONSTRAINT "event_auctions_payment_window_chk" CHECK ("payment_window_hours" > 0 AND "payment_window_hours" <= 168),
  CONSTRAINT "event_auctions_scope_district_chk" CHECK (
    ("scope" = 'province' AND "district_id" IS NULL)
    OR ("scope" = 'district' AND "district_id" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "event_auctions_one_active_per_event_uidx"
  ON "event_auctions" ("event_id")
  WHERE "status" IN ('draft', 'open', 'closed', 'winner_selected', 'payment_pending', 'payment_defaulted');
CREATE INDEX "event_auctions_status_time_idx" ON "event_auctions" ("status", "opens_at", "closes_at");
CREATE INDEX "event_auctions_scope_idx" ON "event_auctions" ("province_id", "district_id", "status", "closes_at", "public_id");

CREATE TABLE "auction_required_amenities" (
  "auction_id" uuid NOT NULL REFERENCES "event_auctions"("id") ON DELETE cascade,
  "amenity_id" uuid NOT NULL REFERENCES "organization_amenities"("id") ON DELETE restrict,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "auction_required_amenities_pk" PRIMARY KEY ("auction_id", "amenity_id")
);

CREATE TABLE "auction_bids" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "auction_id" uuid NOT NULL REFERENCES "event_auctions"("id") ON DELETE restrict,
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE restrict,
  "submitted_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "amount_kurus" bigint NOT NULL,
  "status" "auction_bid_status" DEFAULT 'submitted' NOT NULL,
  "revision_number" integer DEFAULT 1 NOT NULL,
  "capacity_snapshot" integer NOT NULL,
  "amenity_snapshot_json" jsonb NOT NULL,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "withdrawn_at" timestamp with time zone,
  "disqualified_at" timestamp with time zone,
  "disqualification_reason" varchar(1000),
  CONSTRAINT "auction_bids_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "auction_bids_id_auction_uidx" UNIQUE ("id", "auction_id"),
  CONSTRAINT "auction_bids_amount_positive_chk" CHECK ("amount_kurus" > 0),
  CONSTRAINT "auction_bids_revision_positive_chk" CHECK ("revision_number" > 0),
  CONSTRAINT "auction_bids_capacity_snapshot_positive_chk" CHECK ("capacity_snapshot" > 0)
);
CREATE UNIQUE INDEX "auction_bids_one_active_profile_uidx"
  ON "auction_bids" ("auction_id", "organization_profile_id")
  WHERE "status" IN ('submitted', 'selected');
CREATE INDEX "auction_bids_auction_status_idx" ON "auction_bids" ("auction_id", "status", "submitted_at", "public_id");
CREATE INDEX "auction_bids_profile_idx" ON "auction_bids" ("organization_profile_id", "status", "submitted_at");

ALTER TABLE "event_auctions"
  ADD CONSTRAINT "event_auctions_selected_bid_fk"
  FOREIGN KEY ("selected_bid_id", "id")
  REFERENCES "auction_bids"("id", "auction_id")
  ON DELETE restrict;

CREATE TABLE "auction_bid_revisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bid_id" uuid NOT NULL REFERENCES "auction_bids"("id") ON DELETE restrict,
  "revision_number" integer NOT NULL,
  "amount_kurus" bigint NOT NULL,
  "capacity_snapshot" integer NOT NULL,
  "amenity_snapshot_json" jsonb NOT NULL,
  "changed_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "idempotency_key" varchar(160),
  "request_hash" varchar(128),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "auction_bid_revisions_bid_revision_uidx" UNIQUE ("bid_id", "revision_number"),
  CONSTRAINT "auction_bid_revisions_idempotency_uidx" UNIQUE ("bid_id", "idempotency_key"),
  CONSTRAINT "auction_bid_revisions_amount_positive_chk" CHECK ("amount_kurus" > 0),
  CONSTRAINT "auction_bid_revisions_revision_positive_chk" CHECK ("revision_number" > 0),
  CONSTRAINT "auction_bid_revisions_capacity_snapshot_positive_chk" CHECK ("capacity_snapshot" > 0)
);
CREATE INDEX "auction_bid_revisions_bid_created_idx" ON "auction_bid_revisions" ("bid_id", "created_at");

CREATE TABLE "auction_payment_obligations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "auction_id" uuid NOT NULL,
  "bid_id" uuid NOT NULL,
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE restrict,
  "amount_due_kurus" bigint NOT NULL,
  "due_at" timestamp with time zone NOT NULL,
  "status" "auction_payment_obligation_status" DEFAULT 'pending' NOT NULL,
  "confirmation_method" "auction_payment_confirmation_method",
  "confirmed_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "confirmed_at" timestamp with time zone,
  "defaulted_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "auction_payment_obligations_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "auction_payment_obligations_auction_bid_uidx" UNIQUE ("auction_id", "bid_id"),
  CONSTRAINT "auction_payment_obligations_amount_positive_chk" CHECK ("amount_due_kurus" > 0),
  CONSTRAINT "auction_payment_obligations_bid_fk"
    FOREIGN KEY ("bid_id", "auction_id") REFERENCES "auction_bids"("id", "auction_id") ON DELETE restrict
);
CREATE INDEX "auction_payment_obligations_due_idx" ON "auction_payment_obligations" ("status", "due_at");

CREATE TABLE "auction_penalties" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE restrict,
  "auction_id" uuid NOT NULL REFERENCES "event_auctions"("id") ON DELETE restrict,
  "bid_id" uuid REFERENCES "auction_bids"("id") ON DELETE restrict,
  "type" "auction_penalty_type" NOT NULL,
  "status" "auction_penalty_status" DEFAULT 'active' NOT NULL,
  "reason" varchar(1000) NOT NULL,
  "starts_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ends_at" timestamp with time zone,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "resolved_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "resolved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "auction_penalties_public_id_uidx" UNIQUE ("public_id")
);
CREATE INDEX "auction_penalties_active_profile_idx"
  ON "auction_penalties" ("organization_profile_id", "type", "starts_at")
  WHERE "status" = 'active';

CREATE TABLE "auction_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "auction_id" uuid NOT NULL REFERENCES "event_auctions"("id") ON DELETE restrict,
  "from_status" "auction_status",
  "to_status" "auction_status" NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "reason" varchar(1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX "auction_status_history_auction_idx" ON "auction_status_history" ("auction_id", "created_at");

INSERT INTO "organization_amenities" ("slug", "name_key", "position")
VALUES
  ('wheelchair_access', 'organizations.amenities.wheelchairAccess', 10),
  ('parking', 'organizations.amenities.parking', 20),
  ('wifi', 'organizations.amenities.wifi', 30),
  ('sound_system', 'organizations.amenities.soundSystem', 40),
  ('projector', 'organizations.amenities.projector', 50),
  ('indoor_space', 'organizations.amenities.indoorSpace', 60),
  ('outdoor_space', 'organizations.amenities.outdoorSpace', 70),
  ('food_service', 'organizations.amenities.foodService', 80)
ON CONFLICT ("slug") DO UPDATE
SET "name_key" = EXCLUDED."name_key",
    "position" = EXCLUDED."position",
    "active" = true,
    "updated_at" = now();
