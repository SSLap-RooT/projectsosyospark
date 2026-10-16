-- Populate the selectable profile interests for members who completed the
-- interest survey before user_interests became writable from profile settings.
WITH ranked AS (
  SELECT
    uis.user_id,
    uis.interest_id,
    row_number() OVER (
      PARTITION BY uis.user_id
      ORDER BY uis.score_millis DESC, i.position ASC, i.name ASC
    ) AS position
  FROM user_interest_scores uis
  JOIN interests i ON i.id = uis.interest_id AND i.active = true
  JOIN interest_categories c ON c.id = i.category_id AND c.active = true
  WHERE uis.score_millis > 0
)
INSERT INTO user_interests (user_id, interest_id)
SELECT ranked.user_id, ranked.interest_id
FROM ranked
WHERE ranked.position <= 12
  AND NOT EXISTS (
    SELECT 1
    FROM user_interests existing
    WHERE existing.user_id = ranked.user_id
  )
ON CONFLICT (user_id, interest_id) DO NOTHING;
