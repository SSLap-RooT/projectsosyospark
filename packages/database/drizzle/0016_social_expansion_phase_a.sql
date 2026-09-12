CREATE TYPE saved_entity_type AS ENUM (
  'post',
  'event',
  'group',
  'organization',
  'campaign'
);

CREATE TABLE saved_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type saved_entity_type NOT NULL,
  entity_public_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_items_user_entity_uidx UNIQUE (user_id, entity_type, entity_public_id)
);

CREATE INDEX saved_items_user_created_idx
  ON saved_items (user_id, created_at DESC, id DESC);

CREATE INDEX saved_items_user_type_created_idx
  ON saved_items (user_id, entity_type, created_at DESC, id DESC);
