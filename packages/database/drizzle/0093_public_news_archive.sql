ALTER TABLE local_news_revisions
  ADD COLUMN public_archive boolean NOT NULL DEFAULT false,
  ADD COLUMN category varchar(24) NOT NULL DEFAULT 'news'
    CHECK (category IN ('news', 'announcements', 'culture', 'sports', 'community'));
