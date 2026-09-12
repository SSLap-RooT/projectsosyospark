CREATE TYPE "badge_requirement_type" AS ENUM (
  'event_attendance_count',
  'verified_attendance_count',
  'group_created_count',
  'group_membership_count',
  'post_count',
  'campaign_participation_count',
  'campaign_redeem_count',
  'friendship_count'
);

ALTER TABLE "posts" ADD COLUMN "organization_id" uuid REFERENCES "organizations"("id") ON DELETE set null;
CREATE INDEX "posts_organization_feed_idx" ON "posts" ("organization_id", "status", "published_at", "public_id");

ALTER TABLE "organization_profiles" ADD COLUMN "opening_hours" jsonb;
ALTER TABLE "organization_profiles" ADD COLUMN "verified" boolean NOT NULL DEFAULT false;

ALTER TABLE "badge_definitions" ADD COLUMN "icon_key" varchar(512);
ALTER TABLE "badge_definitions" ADD COLUMN "active" boolean NOT NULL DEFAULT true;
ALTER TABLE "badge_definitions" ADD COLUMN "requirement_type" "badge_requirement_type" NOT NULL DEFAULT 'event_attendance_count';
ALTER TABLE "badge_definitions" ADD COLUMN "requirement_threshold" integer NOT NULL DEFAULT 1;
ALTER TABLE "badge_definitions" ADD COLUMN "updated_at" timestamp with time zone NOT NULL DEFAULT now();
ALTER TABLE "badge_definitions" ADD CONSTRAINT "badge_definitions_threshold_positive_chk" CHECK ("requirement_threshold" > 0);

UPDATE "badge_definitions" SET
  "requirement_type" = 'event_attendance_count',
  "requirement_threshold" = 1,
  "updated_at" = now()
WHERE "slug" = 'first_event';
UPDATE "badge_definitions" SET
  "requirement_type" = 'event_attendance_count',
  "requirement_threshold" = 5,
  "updated_at" = now()
WHERE "slug" = 'five_events';
UPDATE "badge_definitions" SET
  "requirement_type" = 'event_attendance_count',
  "requirement_threshold" = 10,
  "updated_at" = now()
WHERE "slug" = 'ten_events';
UPDATE "badge_definitions" SET
  "requirement_type" = 'verified_attendance_count',
  "requirement_threshold" = 1,
  "updated_at" = now()
WHERE "slug" = 'verified_attendee';
UPDATE "badge_definitions" SET
  "requirement_type" = 'group_membership_count',
  "requirement_threshold" = 1,
  "updated_at" = now()
WHERE "slug" = 'first_group';
UPDATE "badge_definitions" SET
  "requirement_type" = 'group_membership_count',
  "requirement_threshold" = 3,
  "updated_at" = now()
WHERE "slug" = 'active_community';
UPDATE "badge_definitions" SET
  "requirement_type" = 'group_created_count',
  "requirement_threshold" = 1,
  "updated_at" = now()
WHERE "slug" = 'group_founder';
UPDATE "badge_definitions" SET
  "requirement_type" = 'friendship_count',
  "requirement_threshold" = 1,
  "updated_at" = now()
WHERE "slug" = 'first_friendship';
UPDATE "badge_definitions" SET
  "requirement_type" = 'campaign_redeem_count',
  "requirement_threshold" = 1,
  "updated_at" = now()
WHERE "slug" = 'first_campaign_redeem';
UPDATE "badge_definitions" SET
  "requirement_type" = 'campaign_participation_count',
  "requirement_threshold" = 1,
  "updated_at" = now()
WHERE "slug" = 'campaign_explorer';

INSERT INTO "organization_amenities" ("slug", "name_key", "position")
VALUES
  ('outdoor_seating', 'organizations.amenities.outdoorSeating', 40),
  ('takeaway', 'organizations.amenities.takeaway', 50),
  ('kids_area', 'organizations.amenities.kidsArea', 60),
  ('reservation', 'organizations.amenities.reservation', 70),
  ('live_music', 'organizations.amenities.liveMusic', 80),
  ('pet_friendly', 'organizations.amenities.petFriendly', 90)
ON CONFLICT ("slug") DO NOTHING;

CREATE TABLE "organization_menu_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE cascade,
  "public_id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "name" varchar(80) NOT NULL,
  "position" integer NOT NULL DEFAULT 0,
  "active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "organization_menu_categories_public_id_uidx" UNIQUE ("public_id")
);
CREATE INDEX "organization_menu_categories_profile_idx"
  ON "organization_menu_categories" ("organization_profile_id", "position", "public_id");

CREATE TABLE "organization_menu_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "category_id" uuid NOT NULL REFERENCES "organization_menu_categories"("id") ON DELETE cascade,
  "public_id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "name" varchar(120) NOT NULL,
  "description" varchar(400),
  "price_kurus" bigint NOT NULL,
  "image_key" varchar(512),
  "position" integer NOT NULL DEFAULT 0,
  "active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "organization_menu_items_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "organization_menu_items_price_nonnegative_chk" CHECK ("price_kurus" >= 0)
);
CREATE INDEX "organization_menu_items_category_idx"
  ON "organization_menu_items" ("category_id", "position", "public_id");

CREATE TABLE "organization_gallery_images" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE cascade,
  "public_id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "storage_key" varchar(512) NOT NULL,
  "alt_text" varchar(160),
  "position" integer NOT NULL DEFAULT 0,
  "created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "organization_gallery_images_public_id_uidx" UNIQUE ("public_id")
);
CREATE INDEX "organization_gallery_images_profile_idx"
  ON "organization_gallery_images" ("organization_profile_id", "position", "public_id");
