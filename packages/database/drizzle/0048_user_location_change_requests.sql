CREATE TYPE "public"."location_change_request_status" AS ENUM(
  'pending',
  'approved',
  'rejected',
  'cancelled'
);

CREATE TABLE "user_location_change_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "current_province_id" uuid NOT NULL,
  "current_district_id" uuid NOT NULL,
  "requested_province_id" uuid NOT NULL,
  "requested_district_id" uuid NOT NULL,
  "status" "location_change_request_status" DEFAULT 'pending' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewed_at" timestamp with time zone,
  "reviewed_by" uuid,
  "rejection_reason" varchar(500),
  CONSTRAINT "user_location_change_requests_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "user_location_change_requests_current_province_fk"
    FOREIGN KEY ("current_province_id") REFERENCES "provinces"("id") ON DELETE RESTRICT,
  CONSTRAINT "user_location_change_requests_current_district_fk"
    FOREIGN KEY ("current_district_id") REFERENCES "districts"("id") ON DELETE RESTRICT,
  CONSTRAINT "user_location_change_requests_requested_province_fk"
    FOREIGN KEY ("requested_province_id") REFERENCES "provinces"("id") ON DELETE RESTRICT,
  CONSTRAINT "user_location_change_requests_requested_district_fk"
    FOREIGN KEY ("requested_district_id") REFERENCES "districts"("id") ON DELETE RESTRICT,
  CONSTRAINT "user_location_change_requests_reviewed_by_fk"
    FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "user_location_change_requests_review_chk"
    CHECK (
      ("status" = 'pending' AND "reviewed_at" IS NULL AND "reviewed_by" IS NULL)
      OR ("status" IN ('approved', 'rejected') AND "reviewed_at" IS NOT NULL AND "reviewed_by" IS NOT NULL)
      OR ("status" = 'cancelled' AND "reviewed_at" IS NOT NULL AND "reviewed_by" IS NULL)
    ),
  CONSTRAINT "user_location_change_requests_rejection_reason_chk"
    CHECK ("status" = 'rejected' OR "rejection_reason" IS NULL),
  CONSTRAINT "user_location_change_requests_location_changed_chk"
    CHECK (
      "current_province_id" <> "requested_province_id"
      OR "current_district_id" <> "requested_district_id"
    )
);

CREATE UNIQUE INDEX "user_location_change_requests_one_pending_uidx"
  ON "user_location_change_requests" ("user_id")
  WHERE "status" = 'pending';

CREATE INDEX "user_location_change_requests_status_created_idx"
  ON "user_location_change_requests" ("status", "created_at");

CREATE INDEX "user_location_change_requests_user_created_idx"
  ON "user_location_change_requests" ("user_id", "created_at");
