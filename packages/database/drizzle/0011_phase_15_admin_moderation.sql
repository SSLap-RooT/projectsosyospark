CREATE TYPE moderation_target_type AS ENUM (
  'user',
  'post',
  'comment',
  'group',
  'event',
  'organization_profile',
  'ad_campaign'
);
CREATE TYPE moderation_report_status AS ENUM ('open', 'reviewing', 'resolved', 'dismissed');
CREATE TYPE moderation_reason_code AS ENUM (
  'spam',
  'harassment',
  'hate_speech',
  'violence',
  'sexual_content',
  'fraud',
  'privacy',
  'illegal',
  'other'
);
CREATE TYPE moderation_resolution_code AS ENUM (
  'no_violation',
  'action_taken',
  'duplicate',
  'insufficient_context',
  'other'
);
CREATE TYPE moderation_sanction_type AS ENUM (
  'warning',
  'temporary_restriction',
  'suspension',
  'permanent_closure'
);
CREATE TYPE moderation_restriction_scope AS ENUM (
  'posting',
  'commenting',
  'group_creation',
  'event_creation',
  'organization_actions'
);
CREATE TYPE moderation_sanction_status AS ENUM ('active', 'expired', 'revoked');
CREATE TYPE moderation_appeal_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE moderation_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  target_type moderation_target_type NOT NULL,
  target_public_id uuid NOT NULL,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_province_id uuid REFERENCES provinces(id) ON DELETE RESTRICT,
  target_district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  target_geo_scope post_scope,
  target_summary varchar(240),
  reason_code moderation_reason_code NOT NULL,
  description varchar(2000),
  status moderation_report_status NOT NULL DEFAULT 'open',
  assigned_admin_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  resolution_code moderation_resolution_code,
  resolution_note varchar(2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT moderation_reports_public_id_uidx UNIQUE (public_id),
  CONSTRAINT moderation_reports_resolved_status_chk CHECK (
    (status IN ('resolved', 'dismissed') AND resolved_at IS NOT NULL AND resolution_code IS NOT NULL)
    OR (status IN ('open', 'reviewing') AND resolved_at IS NULL)
  )
);

CREATE UNIQUE INDEX moderation_reports_open_duplicate_uidx
  ON moderation_reports (reporter_user_id, target_type, target_public_id)
  WHERE status IN ('open', 'reviewing');
CREATE INDEX moderation_reports_reporter_created_idx
  ON moderation_reports (reporter_user_id, created_at, public_id);
CREATE INDEX moderation_reports_status_scope_idx
  ON moderation_reports (status, target_province_id, target_district_id, created_at, public_id);

CREATE TABLE moderation_report_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES moderation_reports(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  from_status moderation_report_status,
  to_status moderation_report_status NOT NULL,
  action varchar(80) NOT NULL,
  note varchar(2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX moderation_report_history_report_created_idx
  ON moderation_report_history (report_id, created_at);

CREATE TABLE moderation_sanctions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  target_province_id uuid REFERENCES provinces(id) ON DELETE RESTRICT,
  target_district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  sanction_type moderation_sanction_type NOT NULL,
  restriction_scope moderation_restriction_scope,
  reason_code moderation_reason_code NOT NULL,
  admin_note varchar(2000) NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  status moderation_sanction_status NOT NULL DEFAULT 'active',
  issued_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  related_report_id uuid REFERENCES moderation_reports(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT moderation_sanctions_public_id_uidx UNIQUE (public_id),
  CONSTRAINT moderation_sanctions_scope_type_chk CHECK (
    (sanction_type = 'temporary_restriction' AND restriction_scope IS NOT NULL)
    OR (sanction_type <> 'temporary_restriction' AND restriction_scope IS NULL)
  ),
  CONSTRAINT moderation_sanctions_expiry_chk CHECK (
    (sanction_type = 'temporary_restriction' AND expires_at IS NOT NULL AND expires_at > starts_at)
    OR (sanction_type IN ('warning', 'suspension', 'permanent_closure') AND (expires_at IS NULL OR expires_at > starts_at))
  )
);

CREATE INDEX moderation_sanctions_target_active_idx
  ON moderation_sanctions (target_user_id, status, starts_at, expires_at);
CREATE INDEX moderation_sanctions_scope_idx
  ON moderation_sanctions (target_province_id, target_district_id, status, created_at);

CREATE TABLE moderation_sanction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sanction_id uuid NOT NULL REFERENCES moderation_sanctions(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  from_status moderation_sanction_status,
  to_status moderation_sanction_status NOT NULL,
  action varchar(80) NOT NULL,
  note varchar(2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX moderation_sanction_history_sanction_created_idx
  ON moderation_sanction_history (sanction_id, created_at);

CREATE TABLE moderation_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  sanction_id uuid NOT NULL REFERENCES moderation_sanctions(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  message varchar(2000) NOT NULL,
  status moderation_appeal_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  review_note varchar(2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  CONSTRAINT moderation_appeals_public_id_uidx UNIQUE (public_id),
  CONSTRAINT moderation_appeals_reviewed_status_chk CHECK (
    (status = 'pending' AND reviewed_at IS NULL)
    OR (status IN ('approved', 'rejected') AND reviewed_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX moderation_appeals_pending_once_uidx
  ON moderation_appeals (sanction_id, user_id)
  WHERE status = 'pending';
CREATE INDEX moderation_appeals_user_created_idx
  ON moderation_appeals (user_id, created_at, public_id);
CREATE INDEX moderation_appeals_status_created_idx
  ON moderation_appeals (status, created_at, public_id);

CREATE TABLE admin_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action varchar(120) NOT NULL,
  target_type varchar(80) NOT NULL,
  target_public_id varchar(120),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_audit_events_public_id_uidx UNIQUE (public_id)
);

CREATE INDEX admin_audit_events_created_idx ON admin_audit_events (created_at, public_id);
CREATE INDEX admin_audit_events_actor_idx ON admin_audit_events (actor_user_id, created_at);
CREATE INDEX admin_audit_events_action_idx ON admin_audit_events (action, created_at);
CREATE INDEX admin_audit_events_target_idx ON admin_audit_events (target_type, target_public_id, created_at);
