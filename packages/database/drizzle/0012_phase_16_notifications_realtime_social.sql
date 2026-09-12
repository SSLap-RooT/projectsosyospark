CREATE TYPE notification_type AS ENUM (
  'friend_request_received',
  'friend_request_accepted',
  'post_liked',
  'post_commented',
  'post_mentioned',
  'comment_mentioned',
  'group_membership',
  'event_update',
  'organization_approval',
  'ad_approval',
  'auction_result',
  'eft_update',
  'premium_update',
  'moderation_update'
);
CREATE TYPE notification_entity_type AS ENUM (
  'user',
  'post',
  'comment',
  'group',
  'event',
  'organization_profile',
  'ad_campaign',
  'auction',
  'bank_transfer',
  'premium',
  'moderation',
  'story'
);
CREATE TYPE post_kind AS ENUM ('standard', 'repost', 'poll');
CREATE TYPE content_mention_entity_type AS ENUM ('post', 'comment');
CREATE TYPE story_visibility AS ENUM ('public', 'friends');
CREATE TYPE story_media_type AS ENUM ('image');

ALTER TABLE moderation_reports
  ALTER COLUMN target_type TYPE text USING target_type::text;
DROP TYPE moderation_target_type;
CREATE TYPE moderation_target_type AS ENUM (
  'user',
  'post',
  'comment',
  'group',
  'event',
  'organization_profile',
  'ad_campaign',
  'story'
);
ALTER TABLE moderation_reports
  ALTER COLUMN target_type TYPE moderation_target_type USING target_type::moderation_target_type;

ALTER TABLE posts
  ADD COLUMN kind post_kind NOT NULL DEFAULT 'standard',
  ADD COLUMN original_post_id uuid REFERENCES posts(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX posts_author_original_repost_uidx
  ON posts (author_user_id, original_post_id)
  WHERE kind = 'repost' AND original_post_id IS NOT NULL AND status = 'published';
CREATE INDEX posts_original_post_idx ON posts (original_post_id);
ALTER TABLE posts ADD CONSTRAINT posts_repost_consistency_chk CHECK (
  (kind = 'repost' AND original_post_id IS NOT NULL)
  OR (kind <> 'repost' AND original_post_id IS NULL)
);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  type notification_type NOT NULL,
  entity_type notification_entity_type,
  entity_public_id uuid,
  title_key varchar(160) NOT NULL,
  message_key varchar(160) NOT NULL,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key varchar(240) NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_public_id_uidx UNIQUE (public_id),
  CONSTRAINT notifications_dedupe_uidx UNIQUE (recipient_user_id, dedupe_key)
);
CREATE INDEX notifications_recipient_created_idx
  ON notifications (recipient_user_id, created_at DESC, public_id DESC);
CREATE INDEX notifications_recipient_unread_idx
  ON notifications (recipient_user_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE TABLE notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  friend_request_received boolean NOT NULL DEFAULT true,
  friend_request_accepted boolean NOT NULL DEFAULT true,
  post_liked boolean NOT NULL DEFAULT true,
  post_commented boolean NOT NULL DEFAULT true,
  post_mentioned boolean NOT NULL DEFAULT true,
  comment_mentioned boolean NOT NULL DEFAULT true,
  group_membership boolean NOT NULL DEFAULT true,
  event_update boolean NOT NULL DEFAULT true,
  organization_approval boolean NOT NULL DEFAULT true,
  ad_approval boolean NOT NULL DEFAULT true,
  auction_result boolean NOT NULL DEFAULT true,
  eft_update boolean NOT NULL DEFAULT true,
  premium_update boolean NOT NULL DEFAULT true,
  moderation_update boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE post_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  question varchar(240),
  closes_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT post_polls_public_id_uidx UNIQUE (public_id),
  CONSTRAINT post_polls_post_uidx UNIQUE (post_id),
  CONSTRAINT post_polls_closes_future_chk CHECK (closes_at IS NULL OR closes_at > created_at)
);
CREATE TABLE post_poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES post_polls(id) ON DELETE CASCADE,
  body varchar(160) NOT NULL,
  position integer NOT NULL,
  vote_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT post_poll_options_public_id_uidx UNIQUE (public_id),
  CONSTRAINT post_poll_options_poll_position_uidx UNIQUE (poll_id, position),
  CONSTRAINT post_poll_options_poll_body_uidx UNIQUE (poll_id, body),
  CONSTRAINT post_poll_options_position_chk CHECK (position >= 0 AND position < 6),
  CONSTRAINT post_poll_options_vote_count_chk CHECK (vote_count >= 0),
  CONSTRAINT post_poll_options_body_not_blank_chk CHECK (length(btrim(body)) > 0)
);
CREATE TABLE post_poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES post_polls(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES post_poll_options(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT post_poll_votes_poll_user_uidx UNIQUE (poll_id, user_id)
);
CREATE INDEX post_poll_votes_option_idx ON post_poll_votes (option_id);

CREATE TABLE content_mentions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type content_mention_entity_type NOT NULL,
  entity_id uuid NOT NULL,
  mentioned_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT content_mentions_unique_uidx UNIQUE (entity_type, entity_id, mentioned_user_id)
);
CREATE INDEX content_mentions_mentioned_idx ON content_mentions (mentioned_user_id, created_at);

CREATE TABLE stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  visibility story_visibility NOT NULL DEFAULT 'public',
  text varchar(240),
  expires_at timestamptz NOT NULL,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stories_public_id_uidx UNIQUE (public_id),
  CONSTRAINT stories_expiry_chk CHECK (expires_at > created_at)
);
CREATE INDEX stories_scope_active_idx
  ON stories (province_id, district_id, expires_at, created_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX stories_user_created_idx ON stories (user_id, created_at DESC);

CREATE TABLE story_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  storage_key varchar(512) NOT NULL,
  media_type story_media_type NOT NULL,
  mime_type varchar(128) NOT NULL,
  width integer,
  height integer,
  size_bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT story_media_story_uidx UNIQUE (story_id),
  CONSTRAINT story_media_storage_key_uidx UNIQUE (storage_key),
  CONSTRAINT story_media_size_bytes_chk CHECK (size_bytes > 0),
  CONSTRAINT story_media_image_mime_chk CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp'))
);

CREATE TABLE story_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  viewer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT story_views_story_viewer_uidx UNIQUE (story_id, viewer_user_id)
);
CREATE INDEX story_views_story_created_idx ON story_views (story_id, created_at DESC);
