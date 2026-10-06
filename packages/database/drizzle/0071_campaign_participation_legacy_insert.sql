-- The previous release omits the snapshot columns when issuing a participation.
-- Fill only missing fields before NOT NULL checks, including during rollback.
CREATE FUNCTION fill_promo_participation_terms() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  campaign promo_campaigns%ROWTYPE;
BEGIN
  IF NEW.campaign_title IS NULL OR NEW.benefit_text IS NULL OR NEW.terms_text IS NULL THEN
    SELECT * INTO STRICT campaign FROM promo_campaigns WHERE id = NEW.campaign_id FOR SHARE;
    NEW.campaign_title := COALESCE(NEW.campaign_title, campaign.title);
    NEW.benefit_text := COALESCE(NEW.benefit_text, campaign.benefit_text);
    NEW.terms_text := COALESCE(NEW.terms_text, campaign.terms_text);
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER promo_participation_terms_on_insert
BEFORE INSERT ON promo_campaign_participations
FOR EACH ROW EXECUTE FUNCTION fill_promo_participation_terms();
