CREATE TYPE community_role AS ENUM (
  'group_representative',
  'district_representative',
  'province_representative'
);--> statement-breakpoint

CREATE TYPE community_application_status AS ENUM (
  'pending',
  'approved',
  'rejected',
  'withdrawn'
);--> statement-breakpoint

CREATE TABLE community_role_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role community_role NOT NULL,
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  province_id uuid REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  statement varchar(2000) NOT NULL,
  experience varchar(2000),
  status community_application_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  review_reason varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT community_role_applications_public_id_uidx UNIQUE (public_id),
  CONSTRAINT community_applications_statement_chk CHECK (length(trim(statement)) >= 20),
  CONSTRAINT community_applications_scope_chk CHECK (
    (role = 'group_representative' AND group_id IS NOT NULL AND province_id IS NULL AND district_id IS NULL)
    OR (role = 'province_representative' AND group_id IS NULL AND province_id IS NOT NULL AND district_id IS NULL)
    OR (role = 'district_representative' AND group_id IS NULL AND province_id IS NOT NULL AND district_id IS NOT NULL)
  )
);--> statement-breakpoint

CREATE UNIQUE INDEX community_role_applications_pending_uidx
  ON community_role_applications (
    user_id,
    role,
    COALESCE(group_id, '00000000-0000-0000-0000-000000000000'),
    COALESCE(province_id, '00000000-0000-0000-0000-000000000000'),
    COALESCE(district_id, '00000000-0000-0000-0000-000000000000')
  )
  WHERE status = 'pending';--> statement-breakpoint

CREATE INDEX community_role_applications_status_created_idx
  ON community_role_applications (status, created_at DESC, public_id DESC);--> statement-breakpoint

CREATE INDEX community_role_applications_user_idx
  ON community_role_applications (user_id, created_at DESC);--> statement-breakpoint

CREATE TABLE community_role_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role community_role NOT NULL,
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  province_id uuid REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  assigned_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  application_id uuid REFERENCES community_role_applications(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CONSTRAINT community_role_assignments_public_id_uidx UNIQUE (public_id),
  CONSTRAINT community_assignments_scope_chk CHECK (
    (role = 'group_representative' AND group_id IS NOT NULL AND province_id IS NULL AND district_id IS NULL)
    OR (role = 'province_representative' AND group_id IS NULL AND province_id IS NOT NULL AND district_id IS NULL)
    OR (role = 'district_representative' AND group_id IS NULL AND province_id IS NOT NULL AND district_id IS NOT NULL)
  ),
  CONSTRAINT community_assignments_no_self_assign_chk CHECK (
    assigned_by_user_id IS NULL OR assigned_by_user_id <> user_id
  )
);--> statement-breakpoint

CREATE UNIQUE INDEX community_role_assignments_active_uidx
  ON community_role_assignments (
    user_id,
    role,
    COALESCE(group_id, '00000000-0000-0000-0000-000000000000'),
    COALESCE(province_id, '00000000-0000-0000-0000-000000000000'),
    COALESCE(district_id, '00000000-0000-0000-0000-000000000000')
  )
  WHERE active = true AND revoked_at IS NULL;--> statement-breakpoint

CREATE INDEX community_role_assignments_group_idx
  ON community_role_assignments (group_id, active)
  WHERE role = 'group_representative';--> statement-breakpoint

CREATE INDEX community_role_assignments_geo_idx
  ON community_role_assignments (role, province_id, district_id, active);