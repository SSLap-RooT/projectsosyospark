-- STEP 5: a cancelled/defaulted provisional award must not permanently block
-- the same hosting round from selecting the next eligible business.

ALTER TABLE "event_host_provisional_winners"
  DROP CONSTRAINT IF EXISTS "event_host_provisional_winners_round_uidx";

CREATE UNIQUE INDEX "event_host_provisional_winners_one_pending_round_uidx"
  ON "event_host_provisional_winners" ("hosting_round_id")
  WHERE "state" = 'payment_pending';

CREATE OR REPLACE FUNCTION "event_hosting_validate_payment_state"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  payment_status "ledger_transaction_status";
  refund_status "ledger_transaction_status";
  refund_reverses uuid;
  obligation_round uuid;
  obligation_offer uuid;
  obligation_business uuid;
BEGIN
  IF NEW."auction_payment_obligation_id" IS NOT NULL THEN
    SELECT "auction_id", "bid_id", "organization_profile_id"
    INTO obligation_round, obligation_offer, obligation_business
    FROM "auction_payment_obligations"
    WHERE "id" = NEW."auction_payment_obligation_id";

    IF obligation_round IS DISTINCT FROM NEW."hosting_round_id"
      OR obligation_offer IS DISTINCT FROM NEW."source_offer_id"
      OR obligation_business IS DISTINCT FROM NEW."organization_profile_id"
    THEN
      RAISE EXCEPTION 'EVENT_HOSTING_PAYMENT_OBLIGATION_MISMATCH' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW."payment_ledger_transaction_id" IS NOT NULL THEN
    SELECT "status" INTO payment_status
    FROM "ledger_transactions"
    WHERE "id" = NEW."payment_ledger_transaction_id";
  END IF;

  IF NEW."refund_ledger_transaction_id" IS NOT NULL THEN
    SELECT "status", "reversed_transaction_id" INTO refund_status, refund_reverses
    FROM "ledger_transactions"
    WHERE "id" = NEW."refund_ledger_transaction_id";
  END IF;

  IF NEW."payment_state" IN ('paid', 'refund_pending')
    AND (NEW."payment_ledger_transaction_id" IS NULL OR payment_status <> 'posted')
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PAID_REQUIRES_POSTED_LEDGER' USING ERRCODE = '23514';
  END IF;

  IF NEW."payment_state" = 'refunded'
    AND (
      NEW."payment_ledger_transaction_id" IS NULL
      OR payment_status <> 'reversed'
      OR NEW."refund_ledger_transaction_id" IS NULL
      OR refund_status <> 'posted'
      OR refund_reverses IS DISTINCT FROM NEW."payment_ledger_transaction_id"
    )
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_REFUND_REQUIRES_POSTED_REVERSAL' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;
