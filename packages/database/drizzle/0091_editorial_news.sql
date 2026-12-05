CREATE TABLE editorial_news (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  slug varchar(180) NOT NULL UNIQUE,
  province_id uuid NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  source_url text NOT NULL,
  source_name varchar(160) NOT NULL,
  title varchar(140) NOT NULL,
  summary varchar(320) NOT NULL,
  body varchar(6000) NOT NULL,
  category varchar(24) NOT NULL CHECK (category IN ('news', 'announcements', 'culture', 'sports', 'community')),
  status varchar(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'withdrawn')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT editorial_news_publication_date CHECK (status <> 'published' OR published_at IS NOT NULL),
  CONSTRAINT editorial_news_province_source_unique UNIQUE (province_id, source_url)
);
--> statement-breakpoint
CREATE INDEX editorial_news_public_order_idx ON editorial_news(published_at DESC, public_id DESC)
  WHERE status = 'published';
CREATE INDEX editorial_news_province_order_idx ON editorial_news(province_id, published_at DESC, public_id DESC)
  WHERE status = 'published';
