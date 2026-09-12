CREATE TYPE "event_hosting_mode" AS ENUM (
  'no_venue',
  'direct_venue',
  'hosting_offers',
  'sealed_hosting_bid'
);

CREATE TYPE "event_host_assignment_status" AS ENUM (
  'active',
  'cancelled',
  'replaced'
);

CREATE TYPE "event_host_payment_state" AS ENUM (
  'not_required',
  'payment_pending',
  'authorized',
  'paid',
  'refund_pending',
  'refunded',
  'failed'
);

CREATE TABLE "event_hosting_settings" (
  "id" boolean PRIMARY KEY DEFAULT true NOT NULL,
  "small_meeting_max" integer DEFAULT 9 NOT NULL,
  "hosting_offers_max" integer DEFAULT 24 NOT NULL,
  "sealed_bid_suggested_min" integer DEFAULT 25 NOT NULL,
  "sealed_bid_min_registrations" integer DEFAULT 25 NOT NULL,
  "updated_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "event_hosting_settings_singleton_chk" CHECK ("id"),
  CONSTRAINT "event_hosting_settings_values_chk" CHECK (
    "small_meeting_max" >= 0
    AND "hosting_offers_max" >= 0
    AND "sealed_bid_suggested_min" >= 0
    AND "sealed_bid_min_registrations" >= 0
  )
);

INSERT INTO "event_hosting_settings" (
  "id",
  "small_meeting_max",
  "hosting_offers_max",
  "sealed_bid_suggested_min",
  "sealed_bid_min_registrations"
)
VALUES (true, 9, 24, 25, 25)
ON CONFLICT ("id") DO NOTHING;

ALTER TABLE "events" ADD COLUMN "hosting_mode" "event_hosting_mode";

UPDATE "events"
SET "hosting_mode" = CASE
  WHEN EXISTS (
    SELECT 1 FROM "event_auctions" ea WHERE ea."event_id" = "events"."id"
  ) THEN 'sealed_hosting_bid'::"event_hosting_mode"
  ELSE 'direct_venue'::"event_hosting_mode"
END;

ALTER TABLE "events"
  ALTER COLUMN "hosting_mode" SET DEFAULT 'direct_venue',
  ALTER COLUMN "hosting_mode" SET NOT NULL,
  ALTER COLUMN "venue_name" DROP NOT NULL;

ALTER TABLE "events"
  ADD CONSTRAINT "events_hosting_venue_consistency_chk" CHECK (
    ("hosting_mode" = 'no_venue' AND "venue_name" IS NULL)
    OR ("hosting_mode" = 'direct_venue' AND char_length(btrim("venue_name")) > 0)
    OR ("hosting_mode" IN ('hosting_offers', 'sealed_hosting_bid'))
  );

CREATE INDEX "events_hosting_mode_status_idx"
  ON "events" ("hosting_mode", "status", "starts_at", "public_id");

ALTER TABLE "event_auctions"
  ADD COLUMN "mode" "event_hosting_mode" DEFAULT 'sealed_hosting_bid' NOT NULL,
  ADD COLUMN "minimum_registration_count" integer;

UPDATE "event_auctions"
SET "minimum_registration_count" = (
  SELECT "sealed_bid_min_registrations"
  FROM "event_hosting_settings"
  WHERE "id" = true
);

ALTER TABLE "event_auctions"
  ALTER COLUMN "minimum_registration_count" SET NOT NULL,
  ADD CONSTRAINT "event_auctions_hosting_mode_chk"
    CHECK ("mode" IN ('hosting_offers', 'sealed_hosting_bid')),
  ADD CONSTRAINT "event_auctions_min_registrations_chk"
    CHECK ("minimum_registration_count" >= 0);

CREATE INDEX "event_auctions_event_mode_status_idx"
  ON "event_auctions" ("event_id", "mode", "status", "created_at");

CREATE FUNCTION "event_hosting_prepare_round"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  event_mode "event_hosting_mode";
BEGIN
  SELECT "hosting_mode" INTO event_mode
  FROM "events"
  WHERE "id" = NEW."event_id";

  IF event_mode IS NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_EVENT_NOT_FOUND' USING ERRCODE = '23503';
  END IF;

  IF NEW."mode" IS NULL THEN
    NEW."mode" := event_mode;
  END IF;

  IF NEW."mode" NOT IN ('hosting_offers', 'sealed_hosting_bid') THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_MODE_INVALID' USING ERRCODE = '23514';
  END IF;

  IF NEW."mode" IS DISTINCT FROM event_mode THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_MODE_MISMATCH' USING ERRCODE = '23514';
  END IF;

  IF NEW."minimum_registration_count" IS NULL THEN
    SELECT CASE
      WHEN NEW."mode" = 'sealed_hosting_bid' THEN "sealed_bid_min_registrations"
      ELSE 0
    END
    INTO NEW."minimum_registration_count"
    FROM "event_hosting_settings"
    WHERE "id" = true;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_prepare_round_trg"
BEFORE INSERT OR UPDATE OF "event_id", "mode", "minimum_registration_count"
ON "event_auctions"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_prepare_round"();

CREATE FUNCTION "event_hosting_protect_mode_change"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."hosting_mode" IS NOT DISTINCT FROM OLD."hosting_mode" THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "event_auctions" ea
    WHERE ea."event_id" = OLD."id"
      AND ea."status" NOT IN ('cancelled', 'failed')
  ) THEN
    RAISE EXCEPTION 'EVENT_HOSTING_MODE_HAS_ROUND' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "event_host_assignments" eha
    WHERE eha."event_id" = OLD."id"
      AND eha."status" = 'active'
  ) THEN
    RAISE EXCEPTION 'EVENT_HOSTING_MODE_HAS_ACTIVE_ASSIGNMENT' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

ALTER TABLE "auction_bids"
  ADD COLUMN "event_id" uuid,
  ADD COLUMN "participant_benefit" text,
  ADD COLUMN "message" varchar(2000),
  ADD COLUMN "offer_terms_json" jsonb DEFAULT '{}'::jsonb NOT NULL;

UPDATE "auction_bids" b
SET "event_id" = a."event_id"
FROM "event_auctions" a
WHERE a."id" = b."auction_id";

ALTER TABLE "auction_bids"
  ALTER COLUMN "event_id" SET NOT NULL,
  ALTER COLUMN "amount_kurus" DROP NOT NULL,
  DROP CONSTRAINT "auction_bids_amount_positive_chk",
  ADD CONSTRAINT "auction_bids_amount_nonnegative_chk"
    CHECK ("amount_kurus" IS NULL OR "amount_kurus" >= 0),
  ADD CONSTRAINT "auction_bids_offer_terms_object_chk"
    CHECK (jsonb_typeof("offer_terms_json") = 'object'),
  ADD CONSTRAINT "auction_bids_round_event_fk"
    FOREIGN KEY ("auction_id", "event_id")
    REFERENCES "event_auctions"("id", "event_id")
    ON DELETE restrict;

DROP INDEX "auction_bids_one_active_profile_uidx";

CREATE UNIQUE INDEX "auction_bids_round_profile_uidx"
  ON "auction_bids" ("auction_id", "organization_profile_id");

CREATE UNIQUE INDEX "auction_bids_id_round_profile_uidx"
  ON "auction_bids" ("id", "auction_id", "organization_profile_id");

CREATE INDEX "auction_bids_event_status_idx"
  ON "auction_bids" ("event_id", "status", "submitted_at", "public_id");

CREATE FUNCTION "event_hosting_prepare_offer"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  round_event_id uuid;
BEGIN
  SELECT "event_id" INTO round_event_id
  FROM "event_auctions"
  WHERE "id" = NEW."auction_id";

  IF round_event_id IS NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_FOUND' USING ERRCODE = '23503';
  END IF;

  IF NEW."event_id" IS NULL THEN
    NEW."event_id" := round_event_id;
  END IF;

  IF NEW."event_id" IS DISTINCT FROM round_event_id THEN
    RAISE EXCEPTION 'EVENT_HOSTING_OFFER_EVENT_MISMATCH' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_prepare_offer_trg"
BEFORE INSERT OR UPDATE OF "auction_id", "event_id"
ON "auction_bids"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_prepare_offer"();

ALTER TABLE "auction_bid_revisions"
  ALTER COLUMN "amount_kurus" DROP NOT NULL,
  DROP CONSTRAINT "auction_bid_revisions_amount_positive_chk",
  ADD COLUMN "participant_benefit" text,
  ADD COLUMN "message" varchar(2000),
  ADD COLUMN "offer_terms_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  ADD CONSTRAINT "auction_bid_revisions_amount_nonnegative_chk"
    CHECK ("amount_kurus" IS NULL OR "amount_kurus" >= 0),
  ADD CONSTRAINT "auction_bid_revisions_offer_terms_object_chk"
    CHECK (jsonb_typeof("offer_terms_json") = 'object');

CREATE TABLE "event_host_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE restrict,
  "organization_profile_id" uuid NOT NULL REFERENCES "organization_profiles"("id") ON DELETE restrict,
  "hosting_round_id" uuid,
  "source_offer_id" uuid,
  "assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
  "assigned_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE restrict,
  "status" "event_host_assignment_status" DEFAULT 'active' NOT NULL,
  "financial_bid_amount_kurus" bigint,
  "participant_benefit_snapshot" text,
  "reserved_capacity_snapshot" integer NOT NULL,
  "required_facilities_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "official_venue_snapshot" jsonb NOT NULL,
  "relevant_offer_terms_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "payment_state" "event_host_payment_state" DEFAULT 'not_required' NOT NULL,
  "auction_payment_obligation_id" uuid REFERENCES "auction_payment_obligations"("id") ON DELETE restrict,
  "payment_ledger_transaction_id" uuid REFERENCES "ledger_transactions"("id") ON DELETE restrict,
  "refund_ledger_transaction_id" uuid REFERENCES "ledger_transactions"("id") ON DELETE restrict,
  "cancellation_reason" varchar(1000),
  "cancelled_at" timestamp with time zone,
  "cancelled_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "audit_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "event_host_assignments_public_id_uidx" UNIQUE ("public_id"),
  CONSTRAINT "event_host_assignments_round_event_fk"
    FOREIGN KEY ("hosting_round_id", "event_id")
    REFERENCES "event_auctions"("id", "event_id")
    ON DELETE restrict,
  CONSTRAINT "event_host_assignments_offer_round_business_fk"
    FOREIGN KEY ("source_offer_id", "hosting_round_id", "organization_profile_id")
    REFERENCES "auction_bids"("id", "auction_id", "organization_profile_id")
    ON DELETE restrict,
  CONSTRAINT "event_host_assignments_source_pair_chk" CHECK (
    ("hosting_round_id" IS NULL AND "source_offer_id" IS NULL)
    OR ("hosting_round_id" IS NOT NULL AND "source_offer_id" IS NOT NULL)
  ),
  CONSTRAINT "event_host_assignments_amount_nonnegative_chk"
    CHECK ("financial_bid_amount_kurus" IS NULL OR "financial_bid_amount_kurus" >= 0),
  CONSTRAINT "event_host_assignments_capacity_positive_chk"
    CHECK ("reserved_capacity_snapshot" > 0),
  CONSTRAINT "event_host_assignments_snapshot_objects_chk" CHECK (
    jsonb_typeof("required_facilities_snapshot") = 'object'
    AND jsonb_typeof("official_venue_snapshot") = 'object'
    AND jsonb_typeof("relevant_offer_terms_snapshot") = 'object'
    AND jsonb_typeof("audit_metadata") = 'object'
  ),
  CONSTRAINT "event_host_assignments_cancellation_consistency_chk" CHECK (
    ("status" = 'active' AND "cancelled_at" IS NULL AND "cancellation_reason" IS NULL)
    OR ("status" IN ('cancelled', 'replaced') AND "cancelled_at" IS NOT NULL AND "cancellation_reason" IS NOT NULL)
  ),
  CONSTRAINT "event_host_assignments_payment_requirement_chk" CHECK (
    (coalesce("financial_bid_amount_kurus", 0) = 0 AND "payment_state" = 'not_required')
    OR (coalesce("financial_bid_amount_kurus", 0) > 0 AND "payment_state" <> 'not_required')
  )
);

CREATE UNIQUE INDEX "event_host_assignments_one_active_event_uidx"
  ON "event_host_assignments" ("event_id")
  WHERE "status" = 'active';

CREATE UNIQUE INDEX "event_host_assignments_payment_obligation_uidx"
  ON "event_host_assignments" ("auction_payment_obligation_id")
  WHERE "auction_payment_obligation_id" IS NOT NULL;

CREATE INDEX "event_host_assignments_business_status_idx"
  ON "event_host_assignments" ("organization_profile_id", "status", "assigned_at");

CREATE INDEX "event_host_assignments_round_status_idx"
  ON "event_host_assignments" ("hosting_round_id", "status", "assigned_at");

CREATE FUNCTION "event_hosting_validate_assignment"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  event_mode "event_hosting_mode";
  round_mode "event_hosting_mode";
  selected_offer_id uuid;
  offer_status "auction_bid_status";
  offer_amount bigint;
  offer_capacity integer;
  offer_benefit text;
  offer_terms jsonb;
  round_facilities jsonb;
BEGIN
  SELECT "hosting_mode" INTO event_mode
  FROM "events"
  WHERE "id" = NEW."event_id";

  IF NEW."source_offer_id" IS NULL THEN
    IF event_mode <> 'direct_venue' THEN
      RAISE EXCEPTION 'EVENT_HOSTING_ASSIGNMENT_SOURCE_REQUIRED' USING ERRCODE = '23514';
    END IF;
  ELSE
    SELECT
      a."mode",
      a."selected_bid_id",
      a."required_facilities",
      b."status",
      b."amount_kurus",
      b."capacity_snapshot",
      b."participant_benefit",
      b."offer_terms_json"
    INTO
      round_mode,
      selected_offer_id,
      round_facilities,
      offer_status,
      offer_amount,
      offer_capacity,
      offer_benefit,
      offer_terms
    FROM "event_auctions" a
    JOIN "auction_bids" b
      ON b."id" = NEW."source_offer_id"
      AND b."auction_id" = a."id"
      AND b."organization_profile_id" = NEW."organization_profile_id"
    WHERE a."id" = NEW."hosting_round_id"
      AND a."event_id" = NEW."event_id";

    IF round_mode IS NULL THEN
      RAISE EXCEPTION 'EVENT_HOSTING_ASSIGNMENT_SOURCE_INVALID' USING ERRCODE = '23514';
    END IF;

    IF event_mode IS DISTINCT FROM round_mode THEN
      RAISE EXCEPTION 'EVENT_HOSTING_ASSIGNMENT_MODE_MISMATCH' USING ERRCODE = '23514';
    END IF;

    IF selected_offer_id IS DISTINCT FROM NEW."source_offer_id" OR offer_status <> 'selected' THEN
      RAISE EXCEPTION 'EVENT_HOSTING_ASSIGNMENT_OFFER_NOT_ELIGIBLE_WINNER' USING ERRCODE = '23514';
    END IF;

    IF NEW."financial_bid_amount_kurus" IS DISTINCT FROM offer_amount
      OR NEW."reserved_capacity_snapshot" IS DISTINCT FROM offer_capacity
      OR NEW."participant_benefit_snapshot" IS DISTINCT FROM offer_benefit
      OR NEW."relevant_offer_terms_snapshot" IS DISTINCT FROM offer_terms
      OR NEW."required_facilities_snapshot" IS DISTINCT FROM round_facilities
    THEN
      RAISE EXCEPTION 'EVENT_HOSTING_ASSIGNMENT_SNAPSHOT_MISMATCH' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_validate_assignment_trg"
BEFORE INSERT OR UPDATE OF
  "event_id",
  "organization_profile_id",
  "hosting_round_id",
  "source_offer_id",
  "financial_bid_amount_kurus",
  "participant_benefit_snapshot",
  "reserved_capacity_snapshot",
  "required_facilities_snapshot",
  "official_venue_snapshot",
  "relevant_offer_terms_snapshot"
ON "event_host_assignments"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_assignment"();

CREATE FUNCTION "event_hosting_validate_payment_state"()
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

  IF NEW."payment_state" IN ('paid', 'refund_pending', 'refunded')
    AND (NEW."payment_ledger_transaction_id" IS NULL OR payment_status <> 'posted')
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_PAID_REQUIRES_POSTED_LEDGER' USING ERRCODE = '23514';
  END IF;

  IF NEW."payment_state" = 'refunded'
    AND (
      NEW."refund_ledger_transaction_id" IS NULL
      OR refund_status <> 'posted'
      OR refund_reverses IS DISTINCT FROM NEW."payment_ledger_transaction_id"
    )
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_REFUND_REQUIRES_POSTED_REVERSAL' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_validate_payment_state_trg"
BEFORE INSERT OR UPDATE OF
  "payment_state",
  "auction_payment_obligation_id",
  "payment_ledger_transaction_id",
  "refund_ledger_transaction_id"
ON "event_host_assignments"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_validate_payment_state"();

CREATE FUNCTION "event_hosting_preserve_assignment_snapshot"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."event_id" IS DISTINCT FROM OLD."event_id"
    OR NEW."organization_profile_id" IS DISTINCT FROM OLD."organization_profile_id"
    OR NEW."hosting_round_id" IS DISTINCT FROM OLD."hosting_round_id"
    OR NEW."source_offer_id" IS DISTINCT FROM OLD."source_offer_id"
    OR NEW."assigned_at" IS DISTINCT FROM OLD."assigned_at"
    OR NEW."assigned_by_user_id" IS DISTINCT FROM OLD."assigned_by_user_id"
    OR NEW."financial_bid_amount_kurus" IS DISTINCT FROM OLD."financial_bid_amount_kurus"
    OR NEW."participant_benefit_snapshot" IS DISTINCT FROM OLD."participant_benefit_snapshot"
    OR NEW."reserved_capacity_snapshot" IS DISTINCT FROM OLD."reserved_capacity_snapshot"
    OR NEW."required_facilities_snapshot" IS DISTINCT FROM OLD."required_facilities_snapshot"
    OR NEW."official_venue_snapshot" IS DISTINCT FROM OLD."official_venue_snapshot"
    OR NEW."relevant_offer_terms_snapshot" IS DISTINCT FROM OLD."relevant_offer_terms_snapshot"
    OR NEW."audit_metadata" IS DISTINCT FROM OLD."audit_metadata"
    OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ASSIGNMENT_SNAPSHOT_IMMUTABLE' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_preserve_assignment_snapshot_trg"
BEFORE UPDATE ON "event_host_assignments"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_preserve_assignment_snapshot"();

CREATE FUNCTION "event_hosting_prevent_assignment_delete"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'EVENT_HOSTING_ASSIGNMENT_DELETE_FORBIDDEN' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "event_hosting_prevent_assignment_delete_trg"
BEFORE DELETE ON "event_host_assignments"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_prevent_assignment_delete"();

CREATE TRIGGER "event_hosting_protect_mode_change_trg"
BEFORE UPDATE OF "hosting_mode" ON "events"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_protect_mode_change"();
