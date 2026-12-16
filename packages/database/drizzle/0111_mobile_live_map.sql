-- Only explicitly published business pins, preferences and non-identifying hourly bands persist.
CREATE TABLE mobile_map_venues (
 profile_id uuid PRIMARY KEY REFERENCES organization_profiles(id) ON DELETE CASCADE,
 latitude double precision NOT NULL CHECK (latitude BETWEEN 35 AND 43),
 longitude double precision NOT NULL CHECK (longitude BETWEEN 25 AND 46),
 category text NOT NULL CHECK (category IN ('cafe','food','sport','culture','games','outdoor','other')),
 confirmed_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX mobile_map_venue_geo ON mobile_map_venues(latitude, longitude);
--> statement-breakpoint
CREATE TABLE mobile_map_preferences (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 session_id uuid REFERENCES sessions(id) ON DELETE SET NULL,
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 show_friends boolean NOT NULL DEFAULT true,
 share_until timestamptz,
 count_opt_in boolean NOT NULL DEFAULT false,
 background boolean NOT NULL DEFAULT false,
 excluded uuid[] NOT NULL DEFAULT '{}',
 available text,
 available_until timestamptz,
 changed_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE mobile_map_hours (
 profile_id uuid NOT NULL REFERENCES mobile_map_venues(profile_id) ON DELETE CASCADE,
 bucket timestamptz NOT NULL,
 band smallint NOT NULL CHECK (band IN (5,10,20,50)),
 PRIMARY KEY(profile_id,bucket)
);
--> statement-breakpoint
CREATE INDEX mobile_map_hour_expiry ON mobile_map_hours(bucket);
