-- Additive only. Taxonomy reset is a separate, backup-gated operator action.
ALTER TABLE interests ADD COLUMN mandatory boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE interests ADD CONSTRAINT interests_mandatory_active_chk CHECK (NOT mandatory OR active);
--> statement-breakpoint
CREATE FUNCTION apply_mandatory_interests_to_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.account_kind = 'member' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('interest-catalog', 0));
    INSERT INTO user_interests (user_id, interest_id)
    SELECT NEW.id, i.id FROM interests i
    JOIN interest_categories c ON c.id = i.category_id
    WHERE i.mandatory AND i.active AND c.active
    ON CONFLICT (user_id, interest_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER users_mandatory_interests AFTER INSERT OR UPDATE OF account_kind ON users
FOR EACH ROW EXECUTE FUNCTION apply_mandatory_interests_to_member();
--> statement-breakpoint
CREATE FUNCTION apply_mandatory_interest_to_members() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.mandatory AND NEW.active THEN
    INSERT INTO user_interests (user_id, interest_id)
    SELECT id, NEW.id FROM users WHERE account_kind = 'member'
    ON CONFLICT (user_id, interest_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER interests_mandatory_members AFTER INSERT OR UPDATE OF mandatory, active ON interests
FOR EACH ROW EXECUTE FUNCTION apply_mandatory_interest_to_members();
