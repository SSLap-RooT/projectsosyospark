CREATE TYPE theme_preference AS ENUM ('light', 'dark', 'system');

ALTER TABLE user_profiles
  ADD COLUMN theme_preference theme_preference NOT NULL DEFAULT 'system';

CREATE TYPE promo_campaign_status AS ENUM (
  'draft',
  'pending_approval',
  'approved',
  'rejected',
  'active',
  'paused',
  'expired',
  'cancelled'
);

CREATE TYPE promo_campaign_category AS ENUM (
  'food',
  'beverage',
  'retail',
  'services',
  'events',
  'other'
);

CREATE TYPE promo_participation_status AS ENUM (
  'issued',
  'redeemed',
  'expired',
  'cancelled'
);

CREATE TABLE promo_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  organization_profile_id uuid NOT NULL REFERENCES organization_profiles(id) ON DELETE CASCADE,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title varchar(120) NOT NULL,
  description varchar(2000) NOT NULL,
  benefit_text varchar(240) NOT NULL,
  terms_text varchar(4000) NOT NULL,
  category promo_campaign_category NOT NULL DEFAULT 'other',
  image_storage_key varchar(512),
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status promo_campaign_status NOT NULL DEFAULT 'draft',
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  rejection_reason varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promo_campaigns_public_id_uidx UNIQUE (public_id),
  CONSTRAINT promo_campaigns_window_chk CHECK (ends_at > starts_at),
  CONSTRAINT promo_campaigns_title_chk CHECK (char_length(btrim(title)) >= 3)
);

CREATE INDEX promo_campaigns_scope_status_idx
  ON promo_campaigns (province_id, district_id, status, starts_at, ends_at);
CREATE INDEX promo_campaigns_organization_idx
  ON promo_campaigns (organization_id, status, created_at DESC);
CREATE INDEX promo_campaigns_profile_idx
  ON promo_campaigns (organization_profile_id, status);

CREATE TABLE promo_campaign_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES promo_campaigns(id) ON DELETE CASCADE,
  from_status promo_campaign_status,
  to_status promo_campaign_status NOT NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX promo_campaign_status_history_campaign_idx
  ON promo_campaign_status_history (campaign_id, created_at DESC);

CREATE TABLE promo_campaign_participations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES promo_campaigns(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code varchar(16) NOT NULL,
  status promo_participation_status NOT NULL DEFAULT 'issued',
  expires_at timestamptz NOT NULL,
  redeemed_at timestamptz,
  redeemed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promo_campaign_participations_public_id_uidx UNIQUE (public_id),
  CONSTRAINT promo_campaign_participations_code_uidx UNIQUE (code),
  CONSTRAINT promo_campaign_participations_user_campaign_uidx UNIQUE (campaign_id, user_id),
  CONSTRAINT promo_campaign_participations_code_format_chk CHECK (code ~ '^SPK-[A-HJ-NP-Z2-9]{6}$')
);

CREATE INDEX promo_campaign_participations_user_idx
  ON promo_campaign_participations (user_id, status, created_at DESC);
CREATE INDEX promo_campaign_participations_campaign_idx
  ON promo_campaign_participations (campaign_id, status);

CREATE TABLE system_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template_key varchar(80) NOT NULL,
  subject varchar(180) NOT NULL,
  body varchar(8000) NOT NULL,
  sender_label varchar(80) NOT NULL DEFAULT 'SosyoSpark',
  entity_type varchar(80),
  entity_public_id uuid,
  cta_label varchar(80),
  cta_path varchar(300),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT system_messages_public_id_uidx UNIQUE (public_id),
  CONSTRAINT system_messages_cta_path_chk CHECK (
    cta_path IS NULL OR (cta_path LIKE '/%' AND cta_path NOT LIKE '//%')
  )
);

CREATE INDEX system_messages_inbox_idx
  ON system_messages (recipient_user_id, archived_at, created_at DESC);
CREATE INDEX system_messages_unread_idx
  ON system_messages (recipient_user_id, created_at DESC)
  WHERE read_at IS NULL AND archived_at IS NULL;
