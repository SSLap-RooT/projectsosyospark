ALTER TABLE premium_entitlement_settings
  ADD COLUMN standard_interest_post_daily_limit integer NOT NULL DEFAULT 3,
  ADD COLUMN premium_interest_post_daily_limit integer NOT NULL DEFAULT 6,
  ADD CONSTRAINT premium_interest_post_limits_chk CHECK (
    standard_interest_post_daily_limit BETWEEN 0 AND 1000
    AND premium_interest_post_daily_limit BETWEEN 0 AND 1000
  );
