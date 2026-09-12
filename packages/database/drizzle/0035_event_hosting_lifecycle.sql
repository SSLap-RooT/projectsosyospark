-- Event hosting lifecycle protections are deliberately database-backed so stale
-- offers and overlapping official assignments cannot be accepted by bypassing
-- the HTTP layer.

DROP TRIGGER IF EXISTS "event_hosting_protect_mode_change_trg" ON "events";

CREATE OR REPLACE FUNCTION "event_hosting_protect_mode_change"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  cancelled_round record;
BEGIN
  IF NEW."starts_at" IS NOT DISTINCT FROM OLD."starts_at"
    AND NEW."ends_at" IS NOT DISTINCT FROM OLD."ends_at"
    AND NEW."province_id" IS NOT DISTINCT FROM OLD."province_id"
    AND NEW."district_id" IS NOT DISTINCT FROM OLD."district_id"
    AND NEW."capacity" IS NOT DISTINCT FROM OLD."capacity"
    AND NEW."hosting_mode" IS NOT DISTINCT FROM OLD."hosting_mode"
  THEN
    RETURN NEW;
  END IF;

  FOR cancelled_round IN
    SELECT id, status
    FROM "event_auctions"
    WHERE "event_id" = OLD."id"
      AND "status" IN (
        'draft', 'open', 'closed', 'winner_selected', 'payment_pending', 'payment_defaulted'
      )
    FOR UPDATE
  LOOP
    UPDATE "auction_bids"
    SET
      "status" = CASE WHEN "status" = 'selected' THEN 'not_selected' ELSE 'disqualified' END,
      "disqualified_at" = CASE WHEN "status" = 'submitted' THEN now() ELSE "disqualified_at" END,
      "disqualification_reason" = CASE
        WHEN "status" = 'submitted' THEN 'event_material_change'
        ELSE "disqualification_reason"
      END,
      "updated_at" = now()
    WHERE "auction_id" = cancelled_round.id
      AND "status" IN ('submitted', 'selected');

    UPDATE "auction_payment_obligations"
    SET "status" = 'cancelled', "updated_at" = now()
    WHERE "auction_id" = cancelled_round.id
      AND "status" = 'pending';

    UPDATE "event_auctions"
    SET
      "status" = 'cancelled',
      "cancelled_at" = now(),
      "cancellation_reason" = 'event_material_change',
      "updated_at" = now()
    WHERE "id" = cancelled_round.id;

    INSERT INTO "auction_status_history" (
      "auction_id", "from_status", "to_status", "reason"
    ) VALUES (
      cancelled_round.id, cancelled_round.status, 'cancelled', 'event_material_change'
    );
  END LOOP;

  UPDATE "event_host_assignments"
  SET
    "status" = 'cancelled',
    "cancellation_reason" = 'event_material_change_requires_admin_reevaluation',
    "cancelled_at" = now(),
    "updated_at" = now()
  WHERE "event_id" = OLD."id"
    AND "status" = 'active';

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_protect_material_change_trg"
BEFORE UPDATE OF
  "starts_at", "ends_at", "province_id", "district_id", "capacity", "hosting_mode"
ON "events"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_protect_mode_change"();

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

  SELECT "starts_at", "ends_at"
  INTO candidate_start, candidate_end
  FROM "events"
  WHERE "id" = NEW."event_id";

  IF candidate_start IS NULL OR candidate_end IS NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_EVENT_NOT_FOUND' USING ERRCODE = '23503';
  END IF;

  -- Serialize assignment decisions per business; the predicate check below is
  -- then safe under concurrent winner/direct-host selection.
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

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_reject_assignment_overlap_trg"
BEFORE INSERT OR UPDATE OF
  "event_id", "organization_profile_id", "status"
ON "event_host_assignments"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_reject_assignment_overlap"();

