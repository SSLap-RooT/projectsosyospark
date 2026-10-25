ALTER TABLE groups ADD COLUMN interest_category_id uuid REFERENCES interest_categories(id) ON DELETE SET NULL;
ALTER TABLE groups ADD COLUMN interest_review_required boolean NOT NULL DEFAULT true;
CREATE TABLE group_interest_links (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, interest_id)
);
CREATE INDEX group_interest_links_interest_idx ON group_interest_links(interest_id, group_id);
CREATE INDEX groups_interest_category_idx ON groups(interest_category_id, status);
--> statement-breakpoint
WITH matches AS (
  SELECT gc.id AS category_id, min(i.id::text)::uuid AS interest_id, min(i.category_id::text)::uuid AS interest_category_id
  FROM group_categories gc
  JOIN interests i ON i.active AND (i.slug = gc.slug OR lower(btrim(i.name)) = lower(btrim(gc.name_key)))
  JOIN interest_categories ic ON ic.id = i.category_id AND ic.active
  GROUP BY gc.id HAVING count(*) = 1
), migrated AS (
  UPDATE groups g SET interest_category_id = matches.interest_category_id, interest_review_required = false
  FROM matches WHERE g.category_id = matches.category_id
  RETURNING g.id, g.category_id
)
INSERT INTO group_interest_links(group_id, interest_id)
SELECT migrated.id, matches.interest_id FROM migrated JOIN matches ON matches.category_id = migrated.category_id;
--> statement-breakpoint
CREATE FUNCTION validate_group_interest_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM groups g JOIN interests i ON i.id = NEW.interest_id
    WHERE g.id = NEW.group_id AND g.interest_category_id = i.category_id
  ) THEN
    RAISE EXCEPTION 'GROUP_INTEREST_CATEGORY_MISMATCH' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER group_interest_links_validate BEFORE INSERT OR UPDATE ON group_interest_links
FOR EACH ROW EXECUTE FUNCTION validate_group_interest_link();
--> statement-breakpoint
CREATE FUNCTION flag_group_interest_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE groups SET interest_review_required = true
  WHERE id IN (SELECT group_id FROM group_interest_links WHERE interest_id = OLD.id);
  RETURN OLD;
END;
$$;
CREATE TRIGGER interests_group_review BEFORE DELETE ON interests
FOR EACH ROW EXECUTE FUNCTION flag_group_interest_review();
--> statement-breakpoint
CREATE FUNCTION viewer_matches_group_interests(viewer uuid, target_group uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM group_interest_links gil JOIN groups g ON g.id = gil.group_id
    JOIN user_interests ui ON ui.interest_id = gil.interest_id AND ui.user_id = viewer
    JOIN interests i ON i.id = gil.interest_id AND i.active
    JOIN interest_categories ic ON ic.id = i.category_id AND ic.active
    WHERE gil.group_id = target_group AND NOT g.interest_review_required
  )
$$;
CREATE FUNCTION viewer_matches_event_interests(viewer uuid, target_event uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM events e JOIN event_categories ec ON ec.id = e.category_id
    JOIN user_interests ui ON ui.user_id = viewer
    JOIN interests i ON i.id = ui.interest_id AND i.active
    JOIN interest_categories ic ON ic.id = i.category_id AND ic.active
    WHERE e.id = target_event AND (
      i.slug = ec.slug OR EXISTS (
        SELECT 1 FROM recommendation_interest_links ril
        WHERE ril.interest_id = i.id AND ril.event_category_id = e.category_id
      ) OR EXISTS (
        SELECT 1 FROM group_interest_links gil JOIN groups g ON g.id = gil.group_id
        WHERE gil.group_id = e.organizer_group_id AND gil.interest_id = i.id AND NOT g.interest_review_required
      )
    )
  )
$$;
