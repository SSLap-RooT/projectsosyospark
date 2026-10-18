ALTER TABLE post_media_uploads ADD COLUMN has_audio boolean;
--> statement-breakpoint
CREATE TABLE local_reporters (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  status varchar(16) NOT NULL CHECK (status IN ('active', 'revoked')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, province_id)
);
--> statement-breakpoint
CREATE TABLE local_news (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  author_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  district_id uuid NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  post_id uuid UNIQUE REFERENCES posts(id) ON DELETE RESTRICT,
  status varchar(24) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','changes_requested','removed')),
  current_revision integer NOT NULL DEFAULT 1 CHECK (current_revision > 0),
  published_revision integer CHECK (published_revision > 0),
  first_approved_at timestamptz,
  reason varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX local_news_author_created_idx ON local_news(author_user_id, created_at);
CREATE INDEX local_news_review_idx ON local_news(province_id, district_id, status, created_at);
CREATE INDEX local_news_approvals_idx ON local_news(author_user_id, province_id) WHERE first_approved_at IS NOT NULL;
--> statement-breakpoint
CREATE TABLE local_news_revisions (
  news_id uuid NOT NULL REFERENCES local_news(id) ON DELETE RESTRICT,
  revision integer NOT NULL CHECK (revision > 0),
  title varchar(140) NOT NULL,
  body varchar(1800) NOT NULL,
  original_media_confirmed boolean NOT NULL CHECK (original_media_confirmed),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (news_id, revision)
);
--> statement-breakpoint
CREATE TABLE local_news_revision_media (
  news_id uuid NOT NULL,
  revision integer NOT NULL,
  upload_id uuid NOT NULL REFERENCES post_media_uploads(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL,
  PRIMARY KEY (news_id, revision, upload_id),
  FOREIGN KEY (news_id, revision) REFERENCES local_news_revisions(news_id, revision) ON DELETE RESTRICT,
  UNIQUE (news_id, revision, sort_order)
);
--> statement-breakpoint
CREATE TABLE local_news_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  news_id uuid REFERENCES local_news(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  target_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  action varchar(64) NOT NULL,
  revision integer,
  reason varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX local_news_history_news_idx ON local_news_history(news_id, created_at);
