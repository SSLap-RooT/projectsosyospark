CREATE TYPE premium_plan_code AS ENUM ('monthly', 'yearly');
CREATE TYPE premium_subscription_status AS ENUM ('active', 'expired', 'cancelled');
CREATE TYPE ad_scope AS ENUM ('province', 'district');
CREATE TYPE ad_campaign_status AS ENUM (
  'draft',
  'pending_approval',
  'approved',
  'rejected',
  'scheduled',
  'active',
  'completed',
  'cancelled',
  'suspended'
);

CREATE TABLE premium_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  code premium_plan_code NOT NULL,
  active boolean NOT NULL DEFAULT true,
  price_kurus bigint NOT NULL,
  duration_days integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT premium_plans_public_id_uidx UNIQUE (public_id),
  CONSTRAINT premium_plans_code_uidx UNIQUE (code),
  CONSTRAINT premium_plans_price_positive_chk CHECK (price_kurus > 0),
  CONSTRAINT premium_plans_duration_positive_chk CHECK (duration_days > 0)
);

INSERT INTO premium_plans (code, price_kurus, duration_days)
VALUES ('monthly', 9900, 30), ('yearly', 99900, 365)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE premium_entitlement_settings (
  id boolean PRIMARY KEY DEFAULT true,
  standard_group_creation_limit integer NOT NULL DEFAULT 3,
  premium_group_creation_limit integer NOT NULL DEFAULT 10,
  standard_post_media_limit integer NOT NULL DEFAULT 4,
  premium_post_media_limit integer NOT NULL DEFAULT 4,
  updated_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT premium_entitlement_settings_singleton_chk CHECK (id),
  CONSTRAINT premium_entitlement_settings_limits_chk CHECK (
    standard_group_creation_limit >= 0
    AND premium_group_creation_limit >= standard_group_creation_limit
    AND standard_post_media_limit >= 0
    AND premium_post_media_limit >= standard_post_media_limit
    AND premium_post_media_limit <= 4
  )
);

INSERT INTO premium_entitlement_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE user_premium_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  plan_id uuid NOT NULL REFERENCES premium_plans(id) ON DELETE RESTRICT,
  status premium_subscription_status NOT NULL DEFAULT 'active',
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  purchase_ledger_transaction_id uuid NOT NULL REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_premium_subscriptions_public_id_uidx UNIQUE (public_id),
  CONSTRAINT user_premium_subscriptions_window_chk CHECK (expires_at > starts_at)
);

CREATE UNIQUE INDEX user_premium_subscriptions_one_active_uidx
  ON user_premium_subscriptions (user_id)
  WHERE status = 'active';
CREATE INDEX user_premium_subscriptions_user_status_idx
  ON user_premium_subscriptions (user_id, status, expires_at);

CREATE TABLE premium_subscription_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES user_premium_subscriptions(id) ON DELETE CASCADE,
  event_type varchar(80) NOT NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX premium_subscription_history_subscription_created_idx
  ON premium_subscription_history (subscription_id, created_at);

CREATE TABLE ad_pricing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  scope ad_scope NOT NULL,
  duration_days integer NOT NULL,
  price_kurus bigint NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ad_pricing_rules_public_id_uidx UNIQUE (public_id),
  CONSTRAINT ad_pricing_rules_scope_duration_uidx UNIQUE (scope, duration_days),
  CONSTRAINT ad_pricing_rules_duration_positive_chk CHECK (duration_days > 0),
  CONSTRAINT ad_pricing_rules_price_positive_chk CHECK (price_kurus > 0)
);

INSERT INTO ad_pricing_rules (scope, duration_days, price_kurus)
VALUES ('province', 7, 24900), ('district', 7, 9900)
ON CONFLICT (scope, duration_days) DO NOTHING;

CREATE TABLE ad_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_profile_id uuid NOT NULL REFERENCES organization_profiles(id) ON DELETE RESTRICT,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title varchar(120) NOT NULL,
  body varchar(500) NOT NULL,
  image_storage_key varchar(512),
  target_scope ad_scope NOT NULL,
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status ad_campaign_status NOT NULL DEFAULT 'draft',
  price_kurus bigint NOT NULL,
  payment_ledger_transaction_id uuid REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  reviewed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason varchar(1000),
  impressions bigint NOT NULL DEFAULT 0,
  clicks bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ad_campaigns_public_id_uidx UNIQUE (public_id),
  CONSTRAINT ad_campaigns_price_positive_chk CHECK (price_kurus > 0),
  CONSTRAINT ad_campaigns_window_chk CHECK (ends_at > starts_at),
  CONSTRAINT ad_campaigns_scope_district_chk CHECK (
    (target_scope = 'province' AND district_id IS NULL)
    OR (target_scope = 'district' AND district_id IS NOT NULL)
  ),
  CONSTRAINT ad_campaigns_counters_chk CHECK (impressions >= 0 AND clicks >= 0)
);

CREATE INDEX ad_campaigns_org_status_idx ON ad_campaigns (organization_profile_id, status, created_at);
CREATE INDEX ad_campaigns_pending_idx ON ad_campaigns (status, created_at);
CREATE INDEX ad_campaigns_target_province_idx ON ad_campaigns (province_id, status, starts_at, ends_at);
CREATE INDEX ad_campaigns_target_district_idx ON ad_campaigns (province_id, district_id, status, starts_at, ends_at);

CREATE TABLE ad_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
  from_status ad_campaign_status,
  to_status ad_campaign_status NOT NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ad_status_history_campaign_created_idx ON ad_status_history (campaign_id, created_at);
