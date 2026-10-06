ALTER TABLE organization_profiles ADD COLUMN custom_facilities jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE organization_profiles ADD CONSTRAINT organization_profiles_custom_facilities_chk
  CHECK (jsonb_typeof(custom_facilities) = 'array' AND jsonb_array_length(custom_facilities) <= 20);
