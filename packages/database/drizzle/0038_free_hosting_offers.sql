-- STEP 3: HOSTING_OFFERS is a free acquisition flow. Offer terms are mutable
-- only while the round is accepting offers, and no financial obligation may be
-- attached to a free round or its winning assignment.

UPDATE "auction_bids" bid
SET "amount_kurus" = NULL
FROM "event_auctions" round
WHERE round."id" = bid."auction_id"
  AND round."mode" = 'hosting_offers'
  AND bid."amount_kurus" = 0;

UPDATE "auction_bid_revisions" revision
SET "amount_kurus" = NULL
FROM "auction_bids" bid
JOIN "event_auctions" round ON round."id" = bid."auction_id"
WHERE revision."bid_id" = bid."id"
  AND round."mode" = 'hosting_offers'
  AND revision."amount_kurus" = 0;

CREATE FUNCTION "event_hosting_validate_offer_terms_write"()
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

  IF round_status <> 'open' OR now() < round_opens_at OR now() >= round_closes_at THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_OPEN' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."status" <> 'submitted' THEN
    RAISE EXCEPTION 'EVENT_HOSTING_OFFER_NOT_EDITABLE' USING ERRCODE = '23514';
  END IF;

  IF round_mode = 'hosting_offers' AND NEW."amount_kurus" IS NOT NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN' USING ERRCODE = '23514';
  END IF;

  IF round_mode = 'sealed_hosting_bid'
    AND (NEW."amount_kurus" IS NULL OR NEW."amount_kurus" <= 0)
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_SEALED_BID_AMOUNT_REQUIRED' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_validate_offer_insert_trg"
BEFORE INSERT ON "auction_bids"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_offer_terms_write"();

CREATE TRIGGER "event_hosting_validate_offer_terms_update_trg"
BEFORE UPDATE OF
  "auction_id", "amount_kurus", "participant_benefit", "message",
  "offer_terms_json", "capacity_snapshot", "amenity_snapshot_json"
ON "auction_bids"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_offer_terms_write"();

CREATE FUNCTION "event_hosting_validate_offer_withdrawal"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  round_status "auction_status";
  round_opens_at timestamptz;
  round_closes_at timestamptz;
BEGIN
  IF NEW."status" <> 'withdrawn' OR OLD."status" = 'withdrawn' THEN
    RETURN NEW;
  END IF;

  SELECT "status", "opens_at", "closes_at"
  INTO round_status, round_opens_at, round_closes_at
  FROM "event_auctions"
  WHERE "id" = NEW."auction_id"
  FOR SHARE;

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

CREATE TRIGGER "event_hosting_validate_offer_withdrawal_trg"
BEFORE UPDATE OF "status" ON "auction_bids"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_offer_withdrawal"();

CREATE FUNCTION "event_hosting_reject_free_round_payment_obligation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "event_auctions"
    WHERE "id" = NEW."auction_id"
      AND "mode" = 'hosting_offers'
  ) THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PAYMENT_FORBIDDEN' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_reject_free_round_payment_obligation_trg"
BEFORE INSERT OR UPDATE OF "auction_id" ON "auction_payment_obligations"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_reject_free_round_payment_obligation"();

CREATE FUNCTION "event_hosting_validate_free_assignment_finance"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."hosting_round_id" IS NOT NULL AND EXISTS (
    SELECT 1
    FROM "event_auctions"
    WHERE "id" = NEW."hosting_round_id"
      AND "mode" = 'hosting_offers'
  ) AND (
    NEW."financial_bid_amount_kurus" IS NOT NULL
    OR NEW."payment_state" <> 'not_required'
    OR NEW."auction_payment_obligation_id" IS NOT NULL
    OR NEW."payment_ledger_transaction_id" IS NOT NULL
    OR NEW."refund_ledger_transaction_id" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'EVENT_HOSTING_FINANCE_FORBIDDEN' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_validate_free_assignment_finance_trg"
BEFORE INSERT OR UPDATE OF
  "hosting_round_id", "financial_bid_amount_kurus", "payment_state",
  "auction_payment_obligation_id", "payment_ledger_transaction_id",
  "refund_ledger_transaction_id"
ON "event_host_assignments"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_free_assignment_finance"();
