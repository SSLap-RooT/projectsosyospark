-- Keep STEP 3 database guards scoped to HOSTING_OFFERS. The existing sealed
-- auction lifecycle remains unchanged until its dedicated implementation step.

CREATE OR REPLACE FUNCTION "event_hosting_validate_offer_terms_write"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  round_mode "event_hosting_mode";
  round_status "auction_status";
  round_opens_at timestamptz;
  round_closes_at timestamptz;
BEGIN
  SELECT "mode", "status", "opens_at", "closes_at"
  INTO round_mode, round_status, round_opens_at, round_closes_at
  FROM "event_auctions"
  WHERE "id" = NEW."auction_id"
  FOR SHARE;

  IF round_mode IS NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_FOUND' USING ERRCODE = '23503';
  END IF;

  IF round_mode <> 'hosting_offers' THEN
    RETURN NEW;
  END IF;

  IF round_status <> 'open' OR now() < round_opens_at OR now() >= round_closes_at THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_OPEN' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."status" <> 'submitted' THEN
    RAISE EXCEPTION 'EVENT_HOSTING_OFFER_NOT_EDITABLE' USING ERRCODE = '23514';
  END IF;

  IF NEW."amount_kurus" IS NOT NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "event_hosting_validate_offer_withdrawal"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  round_mode "event_hosting_mode";
  round_status "auction_status";
  round_opens_at timestamptz;
  round_closes_at timestamptz;
BEGIN
  IF NEW."status" <> 'withdrawn' OR OLD."status" = 'withdrawn' THEN
    RETURN NEW;
  END IF;

  SELECT "mode", "status", "opens_at", "closes_at"
  INTO round_mode, round_status, round_opens_at, round_closes_at
  FROM "event_auctions"
  WHERE "id" = NEW."auction_id"
  FOR SHARE;

  IF round_mode <> 'hosting_offers' THEN
    RETURN NEW;
  END IF;

  IF OLD."status" <> 'submitted'
    OR round_status <> 'open'
    OR now() < round_opens_at
    OR now() >= round_closes_at
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_OFFER_NOT_WITHDRAWABLE' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;
