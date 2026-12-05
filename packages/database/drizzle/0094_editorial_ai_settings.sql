CREATE TABLE editorial_ai_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  encrypted_key text,
  text_model varchar(160) NOT NULL DEFAULT 'openai/gpt-4.1-mini',
  image_model varchar(160) NOT NULL DEFAULT 'black-forest-labs/flux.2-pro',
  rules varchar(4000) NOT NULL DEFAULT '',
  source_hosts text[],
  publisher_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO editorial_ai_settings (id) VALUES (1);
--> statement-breakpoint
ALTER TABLE editorial_news
  ADD COLUMN post_id uuid UNIQUE REFERENCES posts(id) ON DELETE SET NULL,
  ADD COLUMN image_storage_key varchar(512),
  ADD COLUMN image_width integer,
  ADD COLUMN image_height integer,
  ADD COLUMN image_size_bytes integer,
  ADD COLUMN ai_settings_version integer,
  ADD CONSTRAINT editorial_news_image_metadata_check CHECK (
    (image_storage_key IS NULL AND image_width IS NULL AND image_height IS NULL AND image_size_bytes IS NULL
      AND ai_settings_version IS NULL) OR
    (image_storage_key IS NOT NULL AND image_width IS NOT NULL AND image_width > 0 AND image_height IS NOT NULL
      AND image_height > 0 AND image_size_bytes IS NOT NULL AND image_size_bytes > 0
      AND ai_settings_version IS NOT NULL AND ai_settings_version > 0)
  );
