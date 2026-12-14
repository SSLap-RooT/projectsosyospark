-- Current and former public URLs share one namespace. Every address resolves directly
-- to a stable profile id, including after multiple renames or a return to an old name.
CREATE TABLE organization_profile_addresses (
  slug varchar(160) PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES organization_profiles(id) ON DELETE CASCADE,
  pending_owner_id uuid REFERENCES users(id) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX organization_profile_addresses_profile_idx ON organization_profile_addresses(profile_id);
--> statement-breakpoint
INSERT INTO organization_profile_addresses (slug, profile_id) SELECT slug, id FROM organization_profiles;
--> statement-breakpoint
CREATE FUNCTION record_organization_address() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO organization_profile_addresses (slug, profile_id) VALUES (NEW.slug, NEW.id)
  ON CONFLICT (slug) DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM organization_profile_addresses WHERE slug = NEW.slug AND profile_id = NEW.id) THEN
    RAISE unique_violation USING CONSTRAINT = 'organization_profile_addresses_pkey', MESSAGE = 'Organization address already assigned';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER organization_profile_address AFTER INSERT OR UPDATE OF slug ON organization_profiles
FOR EACH ROW EXECUTE FUNCTION record_organization_address();
--> statement-breakpoint
-- Member applications reserve a future @name without renaming the applicant before approval.
CREATE FUNCTION check_pending_business_handle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('business-handle:' || NEW.normalized_username, 0));
  IF EXISTS (SELECT 1 FROM organization_profile_addresses
             WHERE slug = NEW.normalized_username AND pending_owner_id <> NEW.user_id) THEN
    RAISE unique_violation USING CONSTRAINT = 'user_profiles_normalized_username_uidx', MESSAGE = 'Username reserved';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER user_profiles_pending_handle BEFORE INSERT OR UPDATE OF normalized_username ON user_profiles
FOR EACH ROW EXECUTE FUNCTION check_pending_business_handle();
