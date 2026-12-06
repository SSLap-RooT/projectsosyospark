ALTER TABLE editorial_ai_settings
  ADD COLUMN api_base_url varchar(512) NOT NULL DEFAULT 'https://openrouter.ai/api/v1';
