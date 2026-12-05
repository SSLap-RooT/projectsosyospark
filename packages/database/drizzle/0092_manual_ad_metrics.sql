ALTER TABLE manual_ads
  ADD COLUMN impressions integer NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  ADD COLUMN clicks integer NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  ADD COLUMN tracking_started_at timestamptz NOT NULL DEFAULT now();
