CREATE TABLE "event_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id"),
  "participation_id" uuid NOT NULL REFERENCES "event_participations"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "target" varchar(16) NOT NULL,
  "organization_profile_id" uuid REFERENCES "organization_profiles"("id"),
  "official_host_assignment_id" uuid REFERENCES "event_host_assignments"("id"),
  "province_id" uuid NOT NULL REFERENCES "provinces"("id"),
  "district_id" uuid REFERENCES "districts"("id"),
  "scope" "event_scope" NOT NULL,
  "rating" smallint NOT NULL,
  "body" text NOT NULL,
  "status" varchar(16) DEFAULT 'published' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  "deleted_at" timestamptz,
  CONSTRAINT "event_reviews_target_check" CHECK (target IN ('event', 'business')),
  CONSTRAINT "event_reviews_rating_check" CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT "event_reviews_body_check" CHECK (char_length(btrim(body)) BETWEEN 3 AND 2000),
  CONSTRAINT "event_reviews_status_check" CHECK (status IN ('published', 'deleted', 'removed')),
  CONSTRAINT "event_reviews_business_check" CHECK ((target = 'business' AND organization_profile_id IS NOT NULL AND official_host_assignment_id IS NOT NULL) OR (target = 'event' AND organization_profile_id IS NULL AND official_host_assignment_id IS NULL)),
  CONSTRAINT "event_reviews_district_check" CHECK (scope <> 'district' OR district_id IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "event_reviews_public_id_uq" ON "event_reviews" ("public_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "event_reviews_user_event_target_uq" ON "event_reviews" ("user_id", "event_id", "target");
--> statement-breakpoint
CREATE INDEX "event_reviews_event_published_idx" ON "event_reviews" ("event_id", "created_at" DESC, "public_id" DESC) WHERE status = 'published' AND target = 'event';
--> statement-breakpoint
CREATE INDEX "event_reviews_business_published_idx" ON "event_reviews" ("organization_profile_id", "created_at" DESC, "public_id" DESC) WHERE status = 'published' AND target = 'business';
