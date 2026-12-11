-- Additive, opt-in mobile delivery; this migration does not change existing web tables.
CREATE TABLE mobile_push_devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
 installation_id uuid NOT NULL UNIQUE,
 token text NOT NULL UNIQUE,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mobile_push_devices_user_idx ON mobile_push_devices(user_id);
--> statement-breakpoint
CREATE TABLE mobile_push_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 device_id uuid NOT NULL REFERENCES mobile_push_devices(id) ON DELETE CASCADE,
 event_key text NOT NULL,
 title text NOT NULL,
 body text NOT NULL,
 data jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending',
 attempts integer NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(),
 lease_until timestamptz,
 last_error_code text,
 sent_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT mobile_push_jobs_device_event UNIQUE(device_id,event_key),
 CONSTRAINT mobile_push_jobs_status CHECK(status IN ('pending','processing','sent','failed')),
 CONSTRAINT mobile_push_jobs_attempts CHECK(attempts >= 0)
);
CREATE INDEX mobile_push_jobs_pending_idx ON mobile_push_jobs(status,available_at);
