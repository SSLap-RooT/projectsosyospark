DROP TRIGGER IF EXISTS "event_hosting_validate_selected_payment_obligation_trg"
  ON "auction_payment_obligations";
DROP TRIGGER IF EXISTS "event_hosting_reject_free_round_payment_obligation_trg"
  ON "auction_payment_obligations";

ALTER TABLE "auction_payment_obligations"
  ALTER COLUMN "amount_due_kurus" TYPE bigint
  USING "amount_due_kurus"::bigint;

CREATE OR REPLACE FUNCTION "event_hosting_validate_provisional_winner"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  round_mode "event_hosting_mode";
  round_status "auction_status";
  selected_bid uuid;
  bid_status "auction_bid_status";
  bid_amount bigint;
  bid_capacity integer;
  bid_benefit text;
  bid_terms jsonb;
  round_facilities jsonb;
  obligation_status "auction_payment_obligation_status";
  obligation_round uuid;
  obligation_bid uuid;
  obligation_business uuid;
  obligation_amount bigint;
BEGIN
  SELECT a."mode", a."status", a."selected_bid_id", a."required_facilities",
    b."status", b."amount_kurus", b."capacity_snapshot", b."participant_benefit",
    b."offer_terms_json"
  INTO round_mode, round_status, selected_bid, round_facilities, bid_status,
    bid_amount, bid_capacity, bid_benefit, bid_terms
  FROM "event_auctions" a
  JOIN "auction_bids" b ON b."id" = NEW."source_bid_id"
    AND b."auction_id" = a."id"
    AND b."organization_profile_id" = NEW."organization_profile_id"
  WHERE a."id" = NEW."hosting_round_id" AND a."event_id" = NEW."event_id";

  SELECT "status", "auction_id", "bid_id", "organization_profile_id", "amount_due_kurus"
  INTO obligation_status, obligation_round, obligation_bid, obligation_business, obligation_amount
  FROM "auction_payment_obligations"
  WHERE "id" = NEW."auction_payment_obligation_id";

  IF round_mode <> 'sealed_hosting_bid'
    OR round_status <> 'payment_pending'
    OR selected_bid IS DISTINCT FROM NEW."source_bid_id"
    OR bid_status <> 'selected'
    OR obligation_status <> 'pending'
    OR obligation_round IS DISTINCT FROM NEW."hosting_round_id"
    OR obligation_bid IS DISTINCT FROM NEW."source_bid_id"
    OR obligation_business IS DISTINCT FROM NEW."organization_profile_id"
    OR obligation_amount IS DISTINCT FROM bid_amount
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PROVISIONAL_WINNER_SOURCE_INVALID' USING ERRCODE = '23514';
  END IF;

  IF NEW."financial_bid_amount_kurus" IS DISTINCT FROM bid_amount
    OR NEW."reserved_capacity_snapshot" IS DISTINCT FROM bid_capacity
    OR NEW."participant_benefit_snapshot" IS DISTINCT FROM bid_benefit
    OR NEW."relevant_offer_terms_snapshot" IS DISTINCT FROM bid_terms
    OR NEW."required_facilities_snapshot" IS DISTINCT FROM round_facilities
    OR NEW."payment_state" <> 'payment_pending'
    OR NEW."state" <> 'payment_pending'
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PROVISIONAL_WINNER_SNAPSHOT_MISMATCH' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_validate_selected_payment_obligation_trg"
BEFORE INSERT OR UPDATE OF "auction_id", "bid_id", "organization_profile_id", "amount_due_kurus"
ON "auction_payment_obligations"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_selected_payment_obligation"();

CREATE TRIGGER "event_hosting_reject_free_round_payment_obligation_trg"
BEFORE INSERT OR UPDATE OF "auction_id" ON "auction_payment_obligations"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_reject_free_round_payment_obligation"();
