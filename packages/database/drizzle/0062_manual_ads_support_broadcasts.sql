CREATE TABLE manual_ads (
  public_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_profile_id uuid NOT NULL REFERENCES organization_profiles(id) ON DELETE RESTRICT,
  title varchar(120) NOT NULL,
  body varchar(500) NOT NULL,
  target_scope varchar(16) NOT NULL CHECK (target_scope IN ('province', 'district')),
  active boolean NOT NULL DEFAULT false,
  image_storage_key text,
  image_mobile_storage_key text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT manual_ads_business_unique UNIQUE (organization_profile_id)
);
--> statement-breakpoint
CREATE TABLE contact_tickets (
  public_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  topic varchar(20) NOT NULL CHECK (topic IN ('support', 'advertising', 'rules', 'other')),
  email varchar(254) NOT NULL,
  subject varchar(180) NOT NULL,
  body varchar(8000) NOT NULL,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contact_tickets_queue_idx ON contact_tickets(resolved, created_at);
--> statement-breakpoint
CREATE TABLE system_message_broadcasts (
  public_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  idempotency_key uuid NOT NULL,
  subject varchar(180) NOT NULL,
  body varchar(8000) NOT NULL,
  recipient_count integer NOT NULL DEFAULT 0 CHECK (recipient_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT system_message_broadcasts_actor_key UNIQUE(actor_user_id, idempotency_key)
);