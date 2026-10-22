ALTER TABLE manual_ads ADD COLUMN province_id uuid REFERENCES provinces(id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE manual_ads ADD COLUMN district_id uuid REFERENCES districts(id) ON DELETE RESTRICT;
--> statement-breakpoint
UPDATE manual_ads a
SET province_id = p.province_id,
    district_id = CASE WHEN a.target_scope = 'district' THEN p.district_id ELSE NULL END
FROM organization_profiles p
WHERE a.organization_profile_id = p.id AND a.target_scope IN ('province', 'district');
--> statement-breakpoint
CREATE INDEX manual_ads_region_idx ON manual_ads(target_scope, province_id, district_id);
--> statement-breakpoint
UPDATE user_locations ul
SET changed_at = u.created_at
FROM users u
WHERE ul.user_id = u.id AND ul.is_active = true
  AND NOT EXISTS (
    SELECT 1 FROM user_location_history h
    WHERE h.user_id = ul.user_id AND h.previous_province_id IS NOT NULL
  );
