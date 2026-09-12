-- STEP 4: sealed paid hosting bids remain provisional until a real ledger-backed
-- payment confirms the selected business's obligation.

CREATE TABLE "event_host_provisional_winners" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE restrict,
  "hosting_round_id" uuid NOT NULL REFERENCES "event_auctions"("id") ON DELETE restrict,
  "source_bid_id" uuid NOT NULL REFERENCES "auction_bids"("id") ON DELETE restrict,
  "selected_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "financial_bid_amount_kurus" bigint NOT NULL,
  "participant_benefit_snapshot" text NOT NULL,
  "reserved_capacity_snapshot" integer NOT NULL,
  "required_facilities_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "official_venue_snapshot" jsonb NOT NULL,
  "relevant_offer_terms_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "payment_state" "event_host_payment_state" DEFAULT 'payment_pending' NOT NULL,
  "auction_payment_obligation_id" uuid NOT NULL REFERENCES "auction_payment_obligations"("id") ON DELETE restrict,
  "state" varchar(40) DEFAULT 'payment_pending' NOT NULL,
  "selection_reason" varchar(1000) NOT NULL,
  "audit_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "selected_at" timestamptz DEFAULT now() NOT NULL,
  "promoted_at" timestamptz,
  "cancelled_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "event_host_provisional_winners_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "event_host_provisional_winners_round_uidx" UNIQUE ("hosting_round_id"),
  CONSTRAINT "event_host_provisional_winners_bid_uidx" UNIQUE ("source_bid_id"),
  CONSTRAINT "event_host_provisional_winners_obligation_uidx" UNIQUE ("auction_payment_obligation_id"),
  CONSTRAINT "event_host_provisional_winners_amount_chk" CHECK ("financial_bid_amount_kurus" > 0),
  CONSTRAINT "event_host_provisional_winners_capacity_chk" CHECK ("reserved_capacity_snapshot" > 0),
  CONSTRAINT "event_host_provisional_winners_state_chk" CHECK (
    ("state" = 'payment_pending' AND "payment_state" = 'payment_pending' AND "promoted_at" IS NULL AND "cancelled_at" IS NULL)
    OR ("state" = 'promoted' AND "payment_state" = 'paid' AND "promoted_at" IS NOT NULL AND "cancelled_at" IS NULL)
    OR ("state" = 'cancelled' AND "payment_state" = 'failed' AND "cancelled_at" IS NOT NULL)
  ),
  CONSTRAINT "event_host_provisional_winners_snapshot_objects_chk" CHECK (
    jsonb_typeof("required_facilities_snapshot") = 'object'
    AND jsonb_typeof("official_venue_snapshot") = 'object'
    AND jsonb_typeof("relevant_offer_terms_snapshot") = 'object'
    AND jsonb_typeof("audit_metadata") = 'object'
  ),
  CONSTRAINT "event_host_provisional_winners_round_event_fk"
    FOREIGN KEY ("hosting_round_id", "event_id")
    REFERENCES "event_auctions"("id", "event_id") ON DELETE restrict,
  CONSTRAINT "event_host_provisional_winners_bid_round_business_fk"
    FOREIGN KEY ("source_bid_id", "hosting_round_id", "organization_profile_id")
    REFERENCES "auction_bids"("id", "auction_id", "organization_profile_id") ON DELETE restrict
);

CREATE UNIQUE INDEX "event_host_provisional_winners_one_pending_event_uidx"
  ON "event_host_provisional_winners" ("event_id") WHERE "state" = 'payment_pending';
CREATE INDEX "event_host_provisional_winners_business_state_idx"
  ON "event_host_provisional_winners" ("organization_profile_id", "state", "selected_at");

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

  IF round_status <> 'open' OR now() < round_opens_at OR now() >= round_closes_at THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_OPEN' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."status" <> 'submitted' THEN
    RAISE EXCEPTION 'EVENT_HOSTING_OFFER_NOT_EDITABLE' USING ERRCODE = '23514';
  END IF;

  IF round_mode = 'hosting_offers' AND NEW."amount_kurus" IS NOT NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN' USING ERRCODE = '23514';
  END IF;

  IF round_mode = 'sealed_hosting_bid' THEN
    IF NEW."amount_kurus" IS NULL OR NEW."amount_kurus" <= 0 THEN
      RAISE EXCEPTION 'EVENT_HOSTING_SEALED_BID_AMOUNT_REQUIRED' USING ERRCODE = '23514';
    END IF;
    IF NEW."participant_benefit" IS NULL OR char_length(btrim(NEW."participant_benefit")) = 0 THEN
      RAISE EXCEPTION 'EVENT_HOSTING_PARTICIPANT_BENEFIT_REQUIRED' USING ERRCODE = '23514';
    END IF;
    IF jsonb_typeof(NEW."offer_terms_json"->'facilityCommitments') <> 'array'
      OR jsonb_array_length(NEW."offer_terms_json"->'facilityCommitments') = 0
    THEN
      RAISE EXCEPTION 'EVENT_HOSTING_FACILITY_COMMITMENTS_REQUIRED' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "event_hosting_validate_offer_withdrawal"()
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

CREATE OR REPLACE FUNCTION "event_hosting_validate_selected_payment_obligation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  selected_bid uuid;
  bid_business uuid;
  bid_amount bigint;
  bid_status "auction_bid_status";
  round_mode "event_hosting_mode";
BEGIN
  SELECT a."selected_bid_id", a."mode", b."organization_profile_id", b."amount_kurus", b."status"
  INTO selected_bid, round_mode, bid_business, bid_amount, bid_status
  FROM "event_auctions" a
  JOIN "auction_bids" b ON b."id" = NEW."bid_id" AND b."auction_id" = a."id"
  WHERE a."id" = NEW."auction_id"
  FOR SHARE OF a, b;

  IF round_mode = 'hosting_offers' THEN
    RAISE EXCEPTION 'EVENT_HOSTING_FREE_OFFER_PAYMENT_FORBIDDEN' USING ERRCODE = '23514';
  END IF;
  IF selected_bid IS DISTINCT FROM NEW."bid_id"
    OR bid_status <> 'selected'
    OR bid_business IS DISTINCT FROM NEW."organization_profile_id"
    OR bid_amount IS DISTINCT FROM NEW."amount_due_kurus"::bigint
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PAYMENT_OBLIGATION_SELECTED_BID_REQUIRED' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "event_hosting_validate_selected_payment_obligation_trg"
  ON "auction_payment_obligations";
CREATE TRIGGER "event_hosting_validate_selected_payment_obligation_trg"
BEFORE INSERT OR UPDATE OF "auction_id", "bid_id", "organization_profile_id", "amount_due_kurus"
ON "auction_payment_obligations"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_selected_payment_obligation"();

CREATE FUNCTION "event_hosting_preserve_provisional_winner_snapshot"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."event_id" IS DISTINCT FROM OLD."event_id"
    OR NEW."organization_profile_id" IS DISTINCT FROM OLD."organization_profile_id"
    OR NEW."hosting_round_id" IS DISTINCT FROM OLD."hosting_round_id"
    OR NEW."source_bid_id" IS DISTINCT FROM OLD."source_bid_id"
    OR NEW."selected_by_user_id" IS DISTINCT FROM OLD."selected_by_user_id"
    OR NEW."financial_bid_amount_kurus" IS DISTINCT FROM OLD."financial_bid_amount_kurus"
    OR NEW."participant_benefit_snapshot" IS DISTINCT FROM OLD."participant_benefit_snapshot"
    OR NEW."reserved_capacity_snapshot" IS DISTINCT FROM OLD."reserved_capacity_snapshot"
    OR NEW."required_facilities_snapshot" IS DISTINCT FROM OLD."required_facilities_snapshot"
    OR NEW."official_venue_snapshot" IS DISTINCT FROM OLD."official_venue_snapshot"
    OR NEW."relevant_offer_terms_snapshot" IS DISTINCT FROM OLD."relevant_offer_terms_snapshot"
    OR NEW."auction_payment_obligation_id" IS DISTINCT FROM OLD."auction_payment_obligation_id"
    OR NEW."selection_reason" IS DISTINCT FROM OLD."selection_reason"
    OR NEW."audit_metadata" IS DISTINCT FROM OLD."audit_metadata"
    OR NEW."selected_at" IS DISTINCT FROM OLD."selected_at"
    OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PROVISIONAL_SNAPSHOT_IMMUTABLE' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_preserve_provisional_winner_snapshot_trg"
BEFORE UPDATE ON "event_host_provisional_winners"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_preserve_provisional_winner_snapshot"();

CREATE FUNCTION "event_hosting_validate_provisional_winner"()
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
  obligation_amount integer;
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
    OR obligation_amount::bigint IS DISTINCT FROM bid_amount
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

CREATE TRIGGER "event_hosting_validate_provisional_winner_trg"
BEFORE INSERT ON "event_host_provisional_winners"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_provisional_winner"();

CREATE FUNCTION "event_hosting_prevent_provisional_winner_delete"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'EVENT_HOSTING_PROVISIONAL_WINNER_DELETE_FORBIDDEN' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "event_hosting_prevent_provisional_winner_delete_trg"
BEFORE DELETE ON "event_host_provisional_winners"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_prevent_provisional_winner_delete"();

CREATE FUNCTION "event_hosting_cancel_provisional_after_event_change"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."starts_at" IS DISTINCT FROM OLD."starts_at"
    OR NEW."ends_at" IS DISTINCT FROM OLD."ends_at"
    OR NEW."province_id" IS DISTINCT FROM OLD."province_id"
    OR NEW."district_id" IS DISTINCT FROM OLD."district_id"
    OR NEW."capacity" IS DISTINCT FROM OLD."capacity"
    OR NEW."hosting_mode" IS DISTINCT FROM OLD."hosting_mode"
  THEN
    UPDATE "event_host_provisional_winners"
    SET "state" = 'cancelled', "payment_state" = 'failed',
      "cancelled_at" = now(), "updated_at" = now()
    WHERE "event_id" = OLD."id" AND "state" = 'payment_pending';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_cancel_provisional_after_event_change_trg"
AFTER UPDATE OF "starts_at", "ends_at", "province_id", "district_id", "capacity", "hosting_mode"
ON "events"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_cancel_provisional_after_event_change"();

CREATE OR REPLACE FUNCTION "event_hosting_reject_assignment_overlap"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  candidate_start timestamptz;
  candidate_end timestamptz;
BEGIN
  IF NEW."status" <> 'active' THEN
    RETURN NEW;
  END IF;

  SELECT "starts_at", "ends_at" INTO candidate_start, candidate_end
  FROM "events" WHERE "id" = NEW."event_id";
  IF candidate_start IS NULL OR candidate_end IS NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_EVENT_NOT_FOUND' USING ERRCODE = '23503';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW."organization_profile_id"::text, 0));
  IF EXISTS (
    SELECT 1
    FROM "event_host_assignments" existing
    JOIN "events" hosted_event ON hosted_event."id" = existing."event_id"
    WHERE existing."organization_profile_id" = NEW."organization_profile_id"
      AND existing."status" = 'active'
      AND existing."id" <> NEW."id"
      AND existing."event_id" <> NEW."event_id"
      AND tstzrange(hosted_event."starts_at", hosted_event."ends_at", '[)')
        && tstzrange(candidate_start, candidate_end, '[)')
  ) THEN
    RAISE EXCEPTION 'EVENT_HOSTING_OFFICIAL_HOST_OVERLAP' USING ERRCODE = '23P01';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "event_host_provisional_winners" provisional
    JOIN "events" hosted_event ON hosted_event."id" = provisional."event_id"
    WHERE provisional."organization_profile_id" = NEW."organization_profile_id"
      AND provisional."state" = 'payment_pending'
      AND provisional."event_id" <> NEW."event_id"
      AND tstzrange(hosted_event."starts_at", hosted_event."ends_at", '[)')
        && tstzrange(candidate_start, candidate_end, '[)')
  ) THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PROVISIONAL_HOST_OVERLAP' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$$;
