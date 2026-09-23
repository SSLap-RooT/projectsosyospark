-- Curate category metadata without deleting events, participation or financial history.
LOCK TABLE event_categories, events, recommendation_interest_links IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE retained_event_categories (slug text PRIMARY KEY, name_key text NOT NULL, position integer NOT NULL) ON COMMIT DROP;
INSERT INTO retained_event_categories VALUES
  ('sosyal-bulusma', 'Sosyal Buluşma', 1),
  ('konser', 'Konser', 2),
  ('bireysel', 'Bireysel', 3),
  ('ozel-gun', 'Özel Gün', 4),
  ('grup-etkinligi', 'Grup Etkinliği', 5),
  ('seminer', 'Seminer', 6),
  ('eglence', 'Eğlence', 7),
  ('community', 'events.categories.community', 10),
  ('sports', 'events.categories.sports', 20),
  ('culture', 'events.categories.culture', 30),
  ('education', 'events.categories.education', 40),
  ('children-and-family', 'events.categories.childrenAndFamily', 50),
  ('volunteering', 'events.categories.volunteering', 60);

-- Free normalized names before inserting missing canonical slugs; retain their IDs below.
UPDATE event_categories c SET name_key = 'retired.' || c.id::text
WHERE NOT EXISTS (SELECT 1 FROM retained_event_categories r WHERE r.slug = c.slug);
INSERT INTO event_categories (slug, name_key, position)
SELECT slug, name_key, position FROM retained_event_categories
ON CONFLICT (slug) DO UPDATE SET name_key = EXCLUDED.name_key, position = EXCLUDED.position,
  active = true, updated_at = now();

-- Reclassify any historical event under the general community category.
UPDATE events SET category_id = (SELECT id FROM event_categories WHERE slug = 'community')
WHERE category_id IN (
  SELECT c.id FROM event_categories c
  WHERE NOT EXISTS (SELECT 1 FROM retained_event_categories r WHERE r.slug = c.slug)
);
-- Preserve interest associations and deduplicate before old category cascade cleanup.
INSERT INTO recommendation_interest_links (interest_id, event_category_id)
SELECT DISTINCT l.interest_id, (SELECT id FROM event_categories WHERE slug = 'community')
FROM recommendation_interest_links l JOIN event_categories c ON c.id = l.event_category_id
WHERE NOT EXISTS (SELECT 1 FROM retained_event_categories r WHERE r.slug = c.slug)
ON CONFLICT DO NOTHING;
DELETE FROM event_categories c
WHERE NOT EXISTS (SELECT 1 FROM retained_event_categories r WHERE r.slug = c.slug);