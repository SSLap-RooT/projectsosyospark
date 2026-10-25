ALTER TABLE admin_audit_events ADD COLUMN actor_role varchar(32);
CREATE FUNCTION capture_admin_audit_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT role::text INTO NEW.actor_role FROM platform_role_assignments
  WHERE user_id = NEW.actor_user_id AND active AND revoked_at IS NULL
  ORDER BY CASE role WHEN 'super_admin' THEN 0 WHEN 'province_admin' THEN 1 ELSE 2 END, created_at DESC LIMIT 1;
  RETURN NEW;
END;
$$;
CREATE TRIGGER admin_audit_role_snapshot BEFORE INSERT ON admin_audit_events
FOR EACH ROW EXECUTE FUNCTION capture_admin_audit_role();
--> statement-breakpoint
CREATE TABLE admin_request_audit_events (
  public_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  phase varchar(16) NOT NULL CHECK (phase IN ('started', 'completed')),
  actor_user_id uuid NOT NULL,
  actor_role varchar(32) NOT NULL CHECK (actor_role IN ('super_admin', 'province_admin', 'district_admin')),
  actor_username varchar(120),
  actor_display_name varchar(240),
  province_id uuid REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  action varchar(240) NOT NULL,
  target_type varchar(80) NOT NULL,
  target_public_id varchar(120),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, phase)
);
CREATE INDEX admin_request_audit_time_idx ON admin_request_audit_events(created_at DESC, public_id DESC);
CREATE INDEX admin_request_audit_actor_idx ON admin_request_audit_events(actor_user_id, created_at DESC);
CREATE INDEX admin_request_audit_scope_idx ON admin_request_audit_events(province_id, district_id, created_at DESC);
CREATE INDEX admin_audit_actor_time_idx ON admin_audit_events(actor_user_id, created_at DESC, public_id DESC);
--> statement-breakpoint
CREATE FUNCTION reject_admin_request_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ADMIN_REQUEST_AUDIT_APPEND_ONLY' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER admin_request_audit_append_only BEFORE UPDATE OR DELETE ON admin_request_audit_events
FOR EACH ROW EXECUTE FUNCTION reject_admin_request_audit_mutation();
