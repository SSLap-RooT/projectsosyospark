DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = current_schema()
      AND t.typname = 'moderation_target_type'
      AND e.enumlabel = 'group_chat_message'
  ) THEN
    ALTER TYPE "moderation_target_type" ADD VALUE 'group_chat_message';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "dm_messages" ADD COLUMN IF NOT EXISTS "deleted_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "dm_messages" ADD COLUMN IF NOT EXISTS "deleted_by_user_id" uuid;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'dm_messages'::regclass
      AND contype = 'f'
      AND conkey = ARRAY[(SELECT attnum FROM pg_attribute
                          WHERE attrelid = 'dm_messages'::regclass
                            AND attname = 'deleted_by_user_id')]
      AND confrelid = 'users'::regclass
      AND confdeltype = 'n'
  ) THEN
    ALTER TABLE "dm_messages"
      ADD CONSTRAINT "dm_messages_deleted_by_user_id_users_id_fk"
      FOREIGN KEY ("deleted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recommendation_campaign_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "category" promo_campaign_category NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recommendation_interest_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "interest_id" uuid NOT NULL REFERENCES "interests"("id") ON DELETE CASCADE,
  "event_category_id" uuid REFERENCES "event_categories"("id") ON DELETE CASCADE,
  "group_category_id" uuid REFERENCES "group_categories"("id") ON DELETE CASCADE,
  "campaign_category_id" uuid REFERENCES "recommendation_campaign_categories"("id") ON DELETE CASCADE,
  "business_profile_id" uuid REFERENCES "organization_profiles"("id") ON DELETE CASCADE,
  CONSTRAINT "recommendation_interest_links_one_target" CHECK (
    num_nonnulls("event_category_id", "group_category_id", "campaign_category_id", "business_profile_id") = 1
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "recommendation_interest_links_event_uidx"
  ON "recommendation_interest_links"("event_category_id", "interest_id");
CREATE UNIQUE INDEX IF NOT EXISTS "recommendation_interest_links_group_uidx"
  ON "recommendation_interest_links"("group_category_id", "interest_id");
CREATE UNIQUE INDEX IF NOT EXISTS "recommendation_interest_links_campaign_uidx"
  ON "recommendation_interest_links"("campaign_category_id", "interest_id");
CREATE UNIQUE INDEX IF NOT EXISTS "recommendation_interest_links_business_uidx"
  ON "recommendation_interest_links"("business_profile_id", "interest_id");
CREATE INDEX IF NOT EXISTS "recommendation_interest_links_interest_idx"
  ON "recommendation_interest_links"("interest_id");
--> statement-breakpoint
INSERT INTO "recommendation_campaign_categories" ("category")
SELECT unnest(enum_range(NULL::promo_campaign_category))
ON CONFLICT ("category") DO NOTHING;
--> statement-breakpoint
WITH legacy(category, slugs) AS (VALUES
  ('community', ARRAY['community','local-events','meeting-people']),
  ('sports', ARRAY['outdoor-sports','football']),
  ('culture', ARRAY['cinema','arts','concerts','live-music']),
  ('education', ARRAY['technology']),
  ('volunteering', ARRAY['community']),
  ('children-and-family', ARRAY['local-events'])
)
INSERT INTO "recommendation_interest_links" ("event_category_id", "interest_id")
SELECT c.id, i.id
FROM "event_categories" c
LEFT JOIN legacy l ON l.category = c.slug
JOIN "interests" i ON i.slug = ANY(coalesce(l.slugs, ARRAY[c.slug]))
ON CONFLICT ("event_category_id", "interest_id") DO NOTHING;
--> statement-breakpoint
WITH legacy(category, slugs) AS (VALUES
  ('local-life', ARRAY['local-events','community']),
  ('sports', ARRAY['outdoor-sports','football']),
  ('culture', ARRAY['cinema','arts']),
  ('music', ARRAY['live-music','concerts']),
  ('food', ARRAY['food','coffee']),
  ('technology', ARRAY['technology']),
  ('nature', ARRAY['nature','hiking']),
  ('games', ARRAY['games']),
  ('arts', ARRAY['arts'])
)
INSERT INTO "recommendation_interest_links" ("group_category_id", "interest_id")
SELECT c.id, i.id
FROM "group_categories" c
LEFT JOIN legacy l ON l.category = c.slug
JOIN "interests" i ON i.slug = ANY(coalesce(l.slugs, ARRAY[c.slug]))
ON CONFLICT ("group_category_id", "interest_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "recommendation_interest_links" ("campaign_category_id", "interest_id")
SELECT c.id, i.id
FROM "recommendation_campaign_categories" c
JOIN "interests" i ON i.slug = ANY(
  CASE WHEN c.category = 'food' THEN ARRAY['food','coffee'] ELSE ARRAY[c.category::text] END
)
ON CONFLICT ("campaign_category_id", "interest_id") DO NOTHING;
--> statement-breakpoint
DO $$
DECLARE missing_count integer;
BEGIN
  SELECT count(*) INTO missing_count FROM (
    SELECT id FROM "event_categories" c WHERE NOT EXISTS (
      SELECT 1 FROM "recommendation_interest_links" l WHERE l.event_category_id = c.id
    )
    UNION ALL
    SELECT id FROM "group_categories" c WHERE NOT EXISTS (
      SELECT 1 FROM "recommendation_interest_links" l WHERE l.group_category_id = c.id
    )
    UNION ALL
    SELECT id FROM "recommendation_campaign_categories" c WHERE NOT EXISTS (
      SELECT 1 FROM "recommendation_interest_links" l WHERE l.campaign_category_id = c.id
    )
  ) missing;
  RAISE NOTICE 'Interest mapping backfill: % categories have no links; configure them in survey administration.', missing_count;
END $$;
--> statement-breakpoint
DO $$
DECLARE
  invalid_count integer;
BEGIN
  SELECT count(*) INTO invalid_count
  FROM (VALUES
    ('recommendation_campaign_categories', 'id', 'uuid', 'NO', 'gen_random_uuid()'),
    ('recommendation_campaign_categories', 'category', 'USER-DEFINED', 'NO', NULL),
    ('recommendation_interest_links', 'id', 'uuid', 'NO', 'gen_random_uuid()'),
    ('recommendation_interest_links', 'interest_id', 'uuid', 'NO', NULL),
    ('recommendation_interest_links', 'event_category_id', 'uuid', 'YES', NULL),
    ('recommendation_interest_links', 'group_category_id', 'uuid', 'YES', NULL),
    ('recommendation_interest_links', 'campaign_category_id', 'uuid', 'YES', NULL),
    ('recommendation_interest_links', 'business_profile_id', 'uuid', 'YES', NULL),
    ('dm_messages', 'deleted_at', 'timestamp with time zone', 'YES', NULL),
    ('dm_messages', 'deleted_by_user_id', 'uuid', 'YES', NULL)
  ) expected(table_name, column_name, data_type, is_nullable, column_default)
  LEFT JOIN information_schema.columns actual
    ON actual.table_schema = current_schema()
   AND actual.table_name = expected.table_name
   AND actual.column_name = expected.column_name
  WHERE actual.column_name IS NULL
     OR actual.data_type <> expected.data_type
     OR actual.is_nullable <> expected.is_nullable
     OR (expected.column_default IS NOT NULL AND actual.column_default <> expected.column_default);

  IF invalid_count <> 0 THEN
    RAISE EXCEPTION '0059 reconciliation found incompatible columns';
  END IF;

  IF (SELECT udt_name FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'recommendation_campaign_categories'
        AND column_name = 'category') <> 'promo_campaign_category' THEN
    RAISE EXCEPTION '0059 reconciliation found incompatible campaign category enum';
  END IF;

  SELECT count(*) INTO invalid_count
  FROM (VALUES
    ('recommendation_interest_links', 'interest_id', 'interests', 'id', 'c'),
    ('recommendation_interest_links', 'event_category_id', 'event_categories', 'id', 'c'),
    ('recommendation_interest_links', 'group_category_id', 'group_categories', 'id', 'c'),
    ('recommendation_interest_links', 'campaign_category_id', 'recommendation_campaign_categories', 'id', 'c'),
    ('recommendation_interest_links', 'business_profile_id', 'organization_profiles', 'id', 'c'),
    ('dm_messages', 'deleted_by_user_id', 'users', 'id', 'n')
  ) expected(source_table, source_column, target_table, target_column, delete_action)
  LEFT JOIN pg_constraint actual
    ON actual.conrelid = expected.source_table::regclass
   AND actual.confrelid = expected.target_table::regclass
   AND actual.contype = 'f'
   AND actual.confdeltype = expected.delete_action::"char"
   AND actual.conkey = ARRAY[(SELECT attnum FROM pg_attribute
                              WHERE attrelid = expected.source_table::regclass
                                AND attname = expected.source_column)]
   AND actual.confkey = ARRAY[(SELECT attnum FROM pg_attribute
                               WHERE attrelid = expected.target_table::regclass
                                 AND attname = expected.target_column)]
  WHERE actual.oid IS NULL;

  IF invalid_count <> 0 THEN
    RAISE EXCEPTION '0059 reconciliation found missing or incompatible foreign keys';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'recommendation_interest_links_one_target'
      AND conrelid = 'recommendation_interest_links'::regclass
      AND contype = 'c'
  ) THEN
    RAISE EXCEPTION '0059 reconciliation found missing target constraint';
  END IF;

  SELECT count(*) INTO invalid_count
  FROM (VALUES
    ('recommendation_campaign_categories_category_key', true),
    ('recommendation_interest_links_event_uidx', true),
    ('recommendation_interest_links_group_uidx', true),
    ('recommendation_interest_links_campaign_uidx', true),
    ('recommendation_interest_links_business_uidx', true),
    ('recommendation_interest_links_interest_idx', false)
  ) expected(name, is_unique)
  LEFT JOIN pg_index actual ON actual.indexrelid = to_regclass(expected.name)
  WHERE actual.indexrelid IS NULL OR actual.indisunique <> expected.is_unique;

  IF invalid_count <> 0 THEN
    RAISE EXCEPTION '0059 reconciliation found missing or incompatible indexes';
  END IF;
END $$;
