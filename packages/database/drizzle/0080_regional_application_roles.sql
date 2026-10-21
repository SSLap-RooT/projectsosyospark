WITH eligible AS (
  SELECT DISTINCT ON (cra.user_id)
    cra.user_id,
    CASE cra.role
      WHEN 'province_representative' THEN 'province_admin'::platform_role
      ELSE 'district_admin'::platform_role
    END AS role,
    cra.province_id,
    cra.district_id,
    cra.assigned_by_user_id
  FROM community_role_assignments cra
  JOIN community_role_applications app ON app.id = cra.application_id
    AND app.status = 'approved'
    AND app.user_id = cra.user_id AND app.role = cra.role
    AND app.province_id IS NOT DISTINCT FROM cra.province_id
    AND app.district_id IS NOT DISTINCT FROM cra.district_id
    AND app.reviewed_by_user_id = cra.assigned_by_user_id
  JOIN users applicant ON applicant.id = cra.user_id AND applicant.status = 'active'
  JOIN users reviewer ON reviewer.id = cra.assigned_by_user_id AND reviewer.status = 'active'
  JOIN provinces p ON p.id = cra.province_id
  WHERE cra.active = true AND cra.revoked_at IS NULL
    AND cra.role IN ('province_representative', 'district_representative')
    AND cra.assigned_by_user_id <> cra.user_id
    AND (cra.role = 'province_representative' OR EXISTS (
      SELECT 1 FROM districts d WHERE d.id = cra.district_id AND d.province_id = cra.province_id
    ))
    AND EXISTS (
      SELECT 1 FROM platform_role_assignments reviewer_role
      WHERE reviewer_role.user_id = cra.assigned_by_user_id AND reviewer_role.role = 'super_admin'
        AND reviewer_role.active = true AND reviewer_role.revoked_at IS NULL
    )
    AND NOT EXISTS (
      SELECT 1 FROM platform_role_assignments existing
      WHERE existing.user_id = cra.user_id
    )
  ORDER BY cra.user_id, CASE cra.role WHEN 'province_representative' THEN 0 ELSE 1 END,
    cra.created_at DESC, cra.id DESC
)
INSERT INTO platform_role_assignments (
  user_id, role, province_id, district_id, assigned_by_user_id
)
SELECT user_id, role, province_id, district_id, assigned_by_user_id FROM eligible
ON CONFLICT DO NOTHING;
