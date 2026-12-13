ALTER TABLE premium_entitlement_settings
  ADD COLUMN premium_ad_free boolean NOT NULL DEFAULT true,
  ADD COLUMN standard_daily_story_limit integer NOT NULL DEFAULT 2,
  ADD COLUMN premium_daily_story_limit integer NOT NULL DEFAULT 5,
  ADD CONSTRAINT premium_story_limits_chk CHECK (
    standard_daily_story_limit BETWEEN 1 AND 40
    AND premium_daily_story_limit BETWEEN standard_daily_story_limit AND 40
  );
