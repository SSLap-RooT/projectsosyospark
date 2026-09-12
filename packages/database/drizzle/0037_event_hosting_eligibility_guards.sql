CREATE FUNCTION "event_hosting_protect_open_round_requirements"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."status" <> 'draft'
    AND (
      NEW."mode" IS DISTINCT FROM OLD."mode"
      OR NEW."province_id" IS DISTINCT FROM OLD."province_id"
      OR NEW."district_id" IS DISTINCT FROM OLD."district_id"
      OR NEW."scope" IS DISTINCT FROM OLD."scope"
      OR NEW."minimum_capacity" IS DISTINCT FROM OLD."minimum_capacity"
      OR NEW."minimum_registration_count" IS DISTINCT FROM OLD."minimum_registration_count"
      OR NEW."required_facilities" IS DISTINCT FROM OLD."required_facilities"
    )
  THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_MATERIAL_CHANGE_REQUIRES_CANCEL_REOPEN'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_protect_open_round_requirements_trg"
BEFORE UPDATE OF
  "mode", "province_id", "district_id", "scope", "minimum_capacity",
  "minimum_registration_count", "required_facilities"
ON "event_auctions"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_protect_open_round_requirements"();

CREATE FUNCTION "event_hosting_invalidate_ineligible_profile_assignments"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE "event_host_assignments" assignment
  SET
    "status" = 'cancelled',
    "cancellation_reason" = 'business_became_ineligible_requires_admin_reevaluation',
    "cancelled_at" = now(),
    "updated_at" = now()
  FROM "events" event
  JOIN "organizations" organization ON organization."id" = NEW."organization_id"
  WHERE assignment."organization_profile_id" = NEW."id"
    AND assignment."event_id" = event."id"
    AND assignment."status" = 'active'
    AND (
      NEW."verified" = false
      OR NEW."status" <> 'active'
      OR organization."status" <> 'active'
      OR NEW."province_id" <> event."province_id"
      OR (event."scope" = 'district' AND NEW."district_id" <> event."district_id")
      OR NEW."max_capacity" IS NULL
      OR NEW."max_capacity" < greatest(event."capacity", assignment."reserved_capacity_snapshot")
      OR (
        assignment."required_facilities_snapshot"->>'hasInternet' = 'true'
        AND NEW."has_internet" = false
      )
      OR (
        assignment."required_facilities_snapshot"->>'smokingAllowed' = 'true'
        AND NEW."smoking_allowed" = false
      )
      OR (
        assignment."required_facilities_snapshot"->>'hasKidsArea' = 'true'
        AND NEW."has_kids_area" = false
      )
      OR (
        assignment."required_facilities_snapshot"->>'hasAlcoholService' = 'true'
        AND NEW."has_alcohol_service" = false
      )
      OR (
        assignment."required_facilities_snapshot"->>'hasAirConditioning' = 'true'
        AND NEW."has_air_conditioning" = false
      )
      OR (
        assignment."required_facilities_snapshot"->>'hasMusic' = 'true'
        AND NEW."has_music" = false
      )
      OR (
        assignment."required_facilities_snapshot" ? 'serviceType'
        AND assignment."required_facilities_snapshot"->>'serviceType'
          IS DISTINCT FROM NEW."service_type"::text
      )
    );
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_invalidate_ineligible_profile_assignments_trg"
AFTER UPDATE OF
  "verified", "status", "province_id", "district_id", "max_capacity", "has_internet",
  "service_type", "smoking_allowed", "has_kids_area", "has_alcohol_service",
  "has_air_conditioning", "has_music"
ON "organization_profiles"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_invalidate_ineligible_profile_assignments"();

CREATE FUNCTION "event_hosting_invalidate_ineligible_organization_assignments"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."status" <> 'active' THEN
    UPDATE "event_host_assignments" assignment
    SET
      "status" = 'cancelled',
      "cancellation_reason" = 'business_became_ineligible_requires_admin_reevaluation',
      "cancelled_at" = now(),
      "updated_at" = now()
    FROM "organization_profiles" profile
    WHERE profile."organization_id" = NEW."id"
      AND assignment."organization_profile_id" = profile."id"
      AND assignment."status" = 'active';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_invalidate_ineligible_organization_assignments_trg"
AFTER UPDATE OF "status" ON "organizations"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_invalidate_ineligible_organization_assignments"();

CREATE FUNCTION "event_hosting_invalidate_restricted_assignments"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."status" = 'active' AND (NEW."ends_at" IS NULL OR NEW."ends_at" > now()) THEN
    UPDATE "event_host_assignments"
    SET
      "status" = 'cancelled',
      "cancellation_reason" = 'business_became_ineligible_requires_admin_reevaluation',
      "cancelled_at" = now(),
      "updated_at" = now()
    WHERE "organization_profile_id" = NEW."organization_profile_id"
      AND "status" = 'active';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "event_hosting_invalidate_restricted_assignments_trg"
AFTER INSERT OR UPDATE OF "status", "ends_at" ON "auction_penalties"
FOR EACH ROW EXECUTE FUNCTION "event_hosting_invalidate_restricted_assignments"();

