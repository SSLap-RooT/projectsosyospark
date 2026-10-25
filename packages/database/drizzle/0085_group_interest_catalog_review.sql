CREATE FUNCTION flag_changed_group_interest_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.category_id IS DISTINCT FROM OLD.category_id OR (OLD.active AND NOT NEW.active) THEN
    UPDATE groups SET interest_review_required = true
    WHERE id IN (SELECT group_id FROM group_interest_links WHERE interest_id = OLD.id);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER interests_changed_group_review AFTER UPDATE OF category_id, active ON interests
FOR EACH ROW EXECUTE FUNCTION flag_changed_group_interest_review();
--> statement-breakpoint
CREATE FUNCTION flag_changed_group_category_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE groups SET interest_review_required = true WHERE interest_category_id = OLD.id;
    RETURN OLD;
  END IF;
  IF OLD.active AND NOT NEW.active THEN
    UPDATE groups SET interest_review_required = true WHERE interest_category_id = OLD.id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER interest_categories_deleted_group_review BEFORE DELETE ON interest_categories
FOR EACH ROW EXECUTE FUNCTION flag_changed_group_category_review();
CREATE TRIGGER interest_categories_changed_group_review AFTER UPDATE OF active ON interest_categories
FOR EACH ROW EXECUTE FUNCTION flag_changed_group_category_review();
