ALTER TABLE editorial_news
  ADD COLUMN source_story_signature jsonb,
  ADD COLUMN source_story_hash text;
--> statement-breakpoint
CREATE INDEX editorial_news_story_date_idx
  ON editorial_news ((coalesce(source_published_at, published_at)))
  WHERE published_at IS NOT NULL;
--> statement-breakpoint
CREATE INDEX editorial_news_story_hash_idx ON editorial_news (source_story_hash)
  WHERE published_at IS NOT NULL AND source_story_hash IS NOT NULL;
--> statement-breakpoint
CREATE INDEX editorial_news_published_source_idx ON editorial_news (source_url)
  WHERE published_at IS NOT NULL;
