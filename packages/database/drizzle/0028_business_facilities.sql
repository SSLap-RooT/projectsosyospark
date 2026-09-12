CREATE TYPE "business_service_type" AS ENUM ('SELF_SERVICE', 'WAITER_SERVICE');

ALTER TABLE "organization_profiles"
  ADD COLUMN "has_internet" boolean NOT NULL DEFAULT false,
  ADD COLUMN "service_type" "business_service_type",
  ADD COLUMN "smoking_allowed" boolean NOT NULL DEFAULT false,
  ADD COLUMN "has_kids_area" boolean NOT NULL DEFAULT false,
  ADD COLUMN "has_alcohol_service" boolean NOT NULL DEFAULT false,
  ADD COLUMN "has_air_conditioning" boolean NOT NULL DEFAULT false,
  ADD COLUMN "has_music" boolean NOT NULL DEFAULT false,
  ADD COLUMN "facilities_updated_at" timestamp with time zone;

ALTER TABLE "organization_profiles"
  DROP CONSTRAINT "organization_profiles_max_capacity_positive_chk";

ALTER TABLE "organization_profiles"
  ADD CONSTRAINT "organization_profiles_max_capacity_range_chk"
  CHECK ("max_capacity" IS NULL OR ("max_capacity" > 0 AND "max_capacity" <= 100000));
