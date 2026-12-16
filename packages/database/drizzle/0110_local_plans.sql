CREATE TABLE member_plan_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  topic text NOT NULL DEFAULT '' CHECK (char_length(topic)<=60),
  weekday smallint NOT NULL DEFAULT 0 CHECK (weekday BETWEEN 0 AND 7),
  period text NOT NULL DEFAULT 'all' CHECK (period IN ('all','morning','afternoon','evening')),
  district_id uuid REFERENCES districts(id) ON DELETE SET NULL,
  district_since timestamptz NOT NULL DEFAULT now(),
  series_event_id uuid REFERENCES events(id) ON DELETE SET NULL,
  series_since timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE recommendation_feedback ADD COLUMN reason text CHECK (reason IN ('time','distance','interest'));
