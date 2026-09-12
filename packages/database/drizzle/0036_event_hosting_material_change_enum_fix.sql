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
      "status" = CASE
        WHEN "status" = 'selected' THEN 'not_selected'::"auction_bid_status"
        ELSE 'disqualified'::"auction_bid_status"
      END,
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

