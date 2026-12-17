-- Keep short-lived request details separate from append-only administrator history.
CREATE TABLE security_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  detail jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX security_activity_time_idx ON security_activity(recorded_at);
