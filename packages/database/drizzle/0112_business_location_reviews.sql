CREATE TABLE business_location_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES organization_profiles(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  latitude double precision CHECK (latitude BETWEEN 35 AND 43),
  longitude double precision CHECK (longitude BETWEEN 25 AND 46),
  category text CHECK (category IN ('cafe','food','sport','culture','games','outdoor','other')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  reason text,
  CHECK (num_nonnulls(latitude,longitude,category) IN (0,3)),
  CHECK ((status='pending') = (reviewed_at IS NULL)),
  CHECK (reviewed_by IS DISTINCT FROM requested_by OR reviewed_by IS NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX business_location_pending ON business_location_reviews(profile_id) WHERE status='pending';
--> statement-breakpoint
CREATE INDEX business_location_history ON business_location_reviews(profile_id,requested_at DESC);
