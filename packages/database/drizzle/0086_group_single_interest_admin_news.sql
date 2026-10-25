ALTER TABLE interests ADD COLUMN group_admin_only boolean NOT NULL DEFAULT false;
ALTER TABLE group_interest_links ADD COLUMN admin_assigned boolean NOT NULL DEFAULT false;
UPDATE interests SET group_admin_only = true
WHERE slug IN ('news', 'haberler') OR lower(btrim(name)) IN ('haberler', 'news');
UPDATE groups g SET interest_review_required = true
WHERE (SELECT count(*) FROM group_interest_links gil WHERE gil.group_id = g.id) <> 1
  OR EXISTS (SELECT 1 FROM group_interest_links gil JOIN interests i ON i.id = gil.interest_id
    WHERE gil.group_id = g.id AND i.group_admin_only);
--> statement-breakpoint
CREATE FUNCTION preserve_group_admin_interest_policy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.group_admin_only := NEW.group_admin_only OR NEW.slug IN ('news', 'haberler')
    OR lower(btrim(NEW.name)) IN ('haberler', 'news');
  IF TG_OP = 'UPDATE' THEN
    NEW.group_admin_only := NEW.group_admin_only OR OLD.group_admin_only;
    IF NEW.group_admin_only AND NOT OLD.group_admin_only THEN
      UPDATE groups SET interest_review_required = true
      WHERE id IN (SELECT group_id FROM group_interest_links WHERE interest_id = OLD.id AND NOT admin_assigned);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER interests_group_admin_policy BEFORE INSERT OR UPDATE ON interests
FOR EACH ROW EXECUTE FUNCTION preserve_group_admin_interest_policy();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION validate_group_interest_link() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  selected_category uuid;
  interest_category uuid;
  restricted boolean;
BEGIN
  SELECT interest_category_id INTO selected_category FROM groups WHERE id = NEW.group_id FOR UPDATE;
  SELECT category_id, group_admin_only INTO interest_category, restricted FROM interests WHERE id = NEW.interest_id;
  IF NEW.admin_assigned THEN
    IF NOT coalesce(restricted, false) THEN
      RAISE EXCEPTION 'GROUP_ADMIN_INTEREST_INVALID' USING ERRCODE = '23514';
    END IF;
  ELSIF restricted OR selected_category IS DISTINCT FROM interest_category THEN
    RAISE EXCEPTION 'GROUP_INTEREST_CATEGORY_MISMATCH' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM group_interest_links gil WHERE gil.group_id = NEW.group_id
    AND gil.admin_assigned = NEW.admin_assigned AND gil.interest_id <> NEW.interest_id) THEN
    RAISE EXCEPTION 'GROUP_SINGLE_INTEREST_REQUIRED' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
