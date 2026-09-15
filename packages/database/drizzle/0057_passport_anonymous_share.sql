ALTER TABLE user_profiles
  ADD COLUMN passport_share_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN passport_share_id uuid,
  ADD COLUMN passport_share_created_at timestamptz;
--> statement-breakpoint
CREATE UNIQUE INDEX user_profiles_passport_share_id_uidx ON user_profiles(passport_share_id);
--> statement-breakpoint
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_passport_share_state_chk CHECK (
  (passport_share_enabled AND passport_share_id IS NOT NULL AND passport_share_created_at IS NOT NULL)
  OR (NOT passport_share_enabled AND passport_share_id IS NULL AND passport_share_created_at IS NULL)
);