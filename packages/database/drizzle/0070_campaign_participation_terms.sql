ALTER TABLE promo_campaigns ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK (revision > 0);
--> statement-breakpoint
ALTER TABLE promo_campaign_participations
  ADD COLUMN campaign_title varchar(120),
  ADD COLUMN benefit_text varchar(240),
  ADD COLUMN terms_text varchar(4000);
--> statement-breakpoint
UPDATE promo_campaign_participations p
SET campaign_title = c.title, benefit_text = c.benefit_text, terms_text = c.terms_text
FROM promo_campaigns c WHERE c.id = p.campaign_id;
--> statement-breakpoint
ALTER TABLE promo_campaign_participations
  ALTER COLUMN campaign_title SET NOT NULL,
  ALTER COLUMN benefit_text SET NOT NULL,
  ALTER COLUMN terms_text SET NOT NULL;
--> statement-breakpoint
CREATE FUNCTION protect_promo_participation_terms() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.campaign_id IS DISTINCT FROM OLD.campaign_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.campaign_title IS DISTINCT FROM OLD.campaign_title
    OR NEW.benefit_text IS DISTINCT FROM OLD.benefit_text
    OR NEW.terms_text IS DISTINCT FROM OLD.terms_text
    OR NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
    RAISE EXCEPTION 'CAMPAIGN_PARTICIPATION_TERMS_IMMUTABLE';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER promo_participation_terms_immutable
BEFORE UPDATE ON promo_campaign_participations
FOR EACH ROW EXECUTE FUNCTION protect_promo_participation_terms();
