-- Authenticated members only. Public preview queries still require 'public'.
ALTER TYPE post_visibility ADD VALUE IF NOT EXISTS 'members';
--> statement-breakpoint
CREATE TABLE pending_profile_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  first_name varchar(80),
  last_name varchar(80),
  username varchar(32),
  requested_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(first_name, last_name, username) > 0)
);
--> statement-breakpoint
CREATE INDEX pending_profile_changes_queue_idx ON pending_profile_changes(requested_at,id);
--> statement-breakpoint
-- A separate account conversion or anonymization invalidates the old proposal.
CREATE FUNCTION invalidate_profile_proposal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM pending_profile_changes WHERE user_id = NEW.user_id;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER invalidate_profile_proposal AFTER UPDATE OF first_name,last_name,username ON user_profiles
FOR EACH ROW WHEN ((OLD.first_name,OLD.last_name,OLD.username) IS DISTINCT FROM (NEW.first_name,NEW.last_name,NEW.username))
EXECUTE FUNCTION invalidate_profile_proposal();
