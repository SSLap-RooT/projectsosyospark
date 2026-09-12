CREATE TYPE group_channel_status AS ENUM ('active', 'archived');--> statement-breakpoint

CREATE TABLE group_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  slug varchar(32) NOT NULL,
  name varchar(40) NOT NULL,
  topic varchar(240),
  status group_channel_status NOT NULL DEFAULT 'active',
  is_default boolean NOT NULL DEFAULT false,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  last_message_at timestamptz,
  last_message_preview varchar(240),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_channels_public_id_uidx UNIQUE (public_id),
  CONSTRAINT group_channels_group_slug_uidx UNIQUE (group_id, slug),
  CONSTRAINT group_channels_slug_chk CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);--> statement-breakpoint

CREATE INDEX group_channels_group_status_idx
  ON group_channels (group_id, status, slug);--> statement-breakpoint

CREATE TABLE group_channel_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES group_channels(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body varchar(2000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT group_channel_messages_public_id_uidx UNIQUE (public_id),
  CONSTRAINT group_channel_messages_body_not_blank_chk CHECK (length(trim(body)) > 0)
);--> statement-breakpoint

CREATE INDEX group_channel_messages_channel_created_idx
  ON group_channel_messages (channel_id, created_at DESC, id DESC);--> statement-breakpoint

CREATE TABLE group_channel_reads (
  channel_id uuid NOT NULL REFERENCES group_channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, user_id)
);--> statement-breakpoint

CREATE INDEX group_channel_reads_user_idx
  ON group_channel_reads (user_id, last_read_at DESC);--> statement-breakpoint

INSERT INTO group_channels (group_id, slug, name, is_default, created_by_user_id)
SELECT g.id, 'genel', 'genel', true, g.creator_user_id
FROM groups g
WHERE NOT EXISTS (
  SELECT 1 FROM group_channels c WHERE c.group_id = g.id AND c.slug = 'genel'
);
