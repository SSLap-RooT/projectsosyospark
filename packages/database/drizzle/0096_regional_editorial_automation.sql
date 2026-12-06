CREATE TABLE editorial_ai_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  source_url varchar(2048) NOT NULL,
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  publisher_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category varchar(24) NOT NULL CHECK (category IN ('news', 'announcements', 'culture', 'sports', 'community')),
  text_model varchar(160) NOT NULL,
  image_model varchar(160) NOT NULL,
  rules text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT false,
  activated_at timestamptz,
  next_scan_at timestamptz NOT NULL DEFAULT now(),
  last_scan_at timestamptz,
  last_published_at timestamptz,
  last_result varchar(80),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  CHECK (NOT enabled OR activated_at IS NOT NULL)
);

CREATE INDEX editorial_ai_agents_scan_idx ON editorial_ai_agents (next_scan_at, id) WHERE enabled;
CREATE INDEX editorial_ai_agents_publisher_idx ON editorial_ai_agents (publisher_user_id, province_id, district_id);

ALTER TABLE editorial_ai_settings
  ADD COLUMN automation_lease_id uuid,
  ADD COLUMN automation_lease_until timestamptz;

CREATE TABLE editorial_ai_agent_skips (
  agent_id uuid NOT NULL REFERENCES editorial_ai_agents(id) ON DELETE CASCADE,
  agent_version integer NOT NULL,
  source_url varchar(2048) NOT NULL,
  skipped_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agent_id, agent_version, source_url)
);

ALTER TABLE editorial_news
  ADD COLUMN district_id uuid REFERENCES districts(id) ON DELETE RESTRICT,
  ADD COLUMN agent_id uuid REFERENCES editorial_ai_agents(id) ON DELETE RESTRICT,
  ADD COLUMN source_published_at timestamptz;
