ALTER TYPE "event_participation_status"
  ADD VALUE IF NOT EXISTS 'cancelled_by_participant';

ALTER TABLE "event_check_in_sessions"
  ADD COLUMN "official_host_assignment_id" uuid;

ALTER TABLE "event_check_ins"
  ADD COLUMN "official_host_assignment_id" uuid;

ALTER TABLE "event_check_in_sessions"
  ADD CONSTRAINT "event_check_in_sessions_official_host_fk"
  FOREIGN KEY ("official_host_assignment_id")
  REFERENCES "event_host_assignments"("id") ON DELETE RESTRICT;

ALTER TABLE "event_check_ins"
  ADD CONSTRAINT "event_check_ins_official_host_fk"
  FOREIGN KEY ("official_host_assignment_id")
  REFERENCES "event_host_assignments"("id") ON DELETE RESTRICT;

CREATE INDEX "event_check_in_sessions_official_host_idx"
  ON "event_check_in_sessions" ("official_host_assignment_id");

CREATE INDEX "event_check_ins_official_host_idx"
  ON "event_check_ins" ("official_host_assignment_id");

CREATE FUNCTION "event_check_in_bind_official_host"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  active_assignment_id uuid;
  supplied_event_id uuid;
  supplied_status "event_host_assignment_status";
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW."event_id" IS NOT DISTINCT FROM OLD."event_id"
    AND NEW."official_host_assignment_id" IS NOT DISTINCT FROM OLD."official_host_assignment_id"
  THEN
    RETURN NEW;
  END IF;

  SELECT eha."id"
  INTO active_assignment_id
  FROM "event_host_assignments" eha
  WHERE eha."event_id" = NEW."event_id" AND eha."status" = 'active'
  LIMIT 1;

  IF NEW."official_host_assignment_id" IS NULL THEN
    NEW."official_host_assignment_id" := active_assignment_id;
    RETURN NEW;
  END IF;

  SELECT eha."event_id", eha."status"
  INTO supplied_event_id, supplied_status
  FROM "event_host_assignments" eha
  WHERE eha."id" = NEW."official_host_assignment_id";

  IF supplied_event_id IS NULL
    OR supplied_event_id IS DISTINCT FROM NEW."event_id"
    OR supplied_status <> 'active'
    OR active_assignment_id IS DISTINCT FROM NEW."official_host_assignment_id"
  THEN
    RAISE EXCEPTION 'EVENT_CHECK_IN_OFFICIAL_HOST_CONTEXT_INVALID' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_check_in_sessions_bind_official_host_trg"
BEFORE INSERT OR UPDATE OF "event_id", "official_host_assignment_id"
ON "event_check_in_sessions"
FOR EACH ROW EXECUTE FUNCTION "event_check_in_bind_official_host"();

CREATE TRIGGER "event_check_ins_bind_official_host_trg"
BEFORE INSERT OR UPDATE OF "event_id", "official_host_assignment_id"
ON "event_check_ins"
FOR EACH ROW EXECUTE FUNCTION "event_check_in_bind_official_host"();
