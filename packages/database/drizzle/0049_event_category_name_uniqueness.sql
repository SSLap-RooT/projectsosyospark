LOCK TABLE "events", "event_categories" IN SHARE ROW EXCLUSIVE MODE;

WITH "ranked_categories" AS (
  SELECT
    "id" AS "duplicate_id",
    first_value("id") OVER (
      PARTITION BY lower(btrim("name_key"))
      ORDER BY "active" DESC, "created_at" ASC, "id" ASC
    ) AS "canonical_id"
  FROM "event_categories"
)
UPDATE "events" AS "event"
SET "category_id" = "ranked_categories"."canonical_id"
FROM "ranked_categories"
WHERE "event"."category_id" = "ranked_categories"."duplicate_id"
  AND "ranked_categories"."duplicate_id" <> "ranked_categories"."canonical_id";

WITH "ranked_categories" AS (
  SELECT
    "id" AS "duplicate_id",
    first_value("id") OVER (
      PARTITION BY lower(btrim("name_key"))
      ORDER BY "active" DESC, "created_at" ASC, "id" ASC
    ) AS "canonical_id"
  FROM "event_categories"
)
DELETE FROM "event_categories" AS "duplicate"
USING "ranked_categories"
WHERE "duplicate"."id" = "ranked_categories"."duplicate_id"
  AND "ranked_categories"."duplicate_id" <> "ranked_categories"."canonical_id";

CREATE UNIQUE INDEX "event_categories_name_normalized_uidx"
  ON "event_categories" (lower(btrim("name_key")));
