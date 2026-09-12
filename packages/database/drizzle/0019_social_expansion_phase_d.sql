ALTER TYPE "public"."moderation_restriction_scope" ADD VALUE IF NOT EXISTS 'messaging';--> statement-breakpoint

CREATE TABLE dm_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_low_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_message_at timestamptz,
  last_message_preview varchar(240),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dm_conversations_public_id_uidx UNIQUE (public_id),
  CONSTRAINT dm_conversations_pair_uidx UNIQUE (user_low_id, user_high_id),
  CONSTRAINT dm_conversations_pair_order_chk CHECK (user_low_id < user_high_id),
  CONSTRAINT dm_conversations_not_self_chk CHECK (user_low_id <> user_high_id)
);--> statement-breakpoint

CREATE TABLE dm_participants (
  conversation_id uuid NOT NULL REFERENCES dm_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);--> statement-breakpoint

CREATE INDEX dm_participants_user_idx
  ON dm_participants (user_id, conversation_id);--> statement-breakpoint

CREATE TABLE dm_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES dm_conversations(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body varchar(2000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dm_messages_public_id_uidx UNIQUE (public_id),
  CONSTRAINT dm_messages_body_not_blank_chk CHECK (length(trim(body)) > 0)
);--> statement-breakpoint

CREATE INDEX dm_messages_conversation_created_idx
  ON dm_messages (conversation_id, created_at DESC, id DESC);--> statement-breakpoint

CREATE INDEX dm_conversations_last_message_idx
  ON dm_conversations (last_message_at DESC, public_id DESC);
