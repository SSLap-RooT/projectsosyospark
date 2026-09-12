ALTER TABLE user_profiles
  ADD COLUMN interest_survey_completed_at timestamptz,
  ADD COLUMN interest_survey_required boolean NOT NULL DEFAULT false;--> statement-breakpoint

CREATE TYPE survey_question_kind AS ENUM ('single_select', 'multi_select');--> statement-breakpoint

CREATE TYPE recommendation_entity_type AS ENUM (
  'event',
  'group',
  'person',
  'business',
  'campaign'
);--> statement-breakpoint

CREATE TABLE interest_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  slug varchar(80) NOT NULL,
  name varchar(120) NOT NULL,
  description varchar(500),
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT interest_categories_public_id_uidx UNIQUE (public_id),
  CONSTRAINT interest_categories_slug_uidx UNIQUE (slug),
  CONSTRAINT interest_categories_slug_chk CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);--> statement-breakpoint

CREATE TABLE interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES interest_categories(id) ON DELETE RESTRICT,
  slug varchar(80) NOT NULL,
  name varchar(120) NOT NULL,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT interests_public_id_uidx UNIQUE (public_id),
  CONSTRAINT interests_slug_uidx UNIQUE (slug),
  CONSTRAINT interests_slug_chk CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);--> statement-breakpoint

CREATE INDEX interests_category_position_idx ON interests (category_id, active, position);--> statement-breakpoint

CREATE TABLE survey_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  version integer NOT NULL DEFAULT 1,
  slug varchar(80) NOT NULL,
  prompt varchar(240) NOT NULL,
  help_text varchar(500),
  kind survey_question_kind NOT NULL DEFAULT 'multi_select',
  required boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT survey_questions_public_id_uidx UNIQUE (public_id),
  CONSTRAINT survey_questions_slug_version_uidx UNIQUE (slug, version),
  CONSTRAINT survey_questions_prompt_chk CHECK (length(trim(prompt)) >= 8)
);--> statement-breakpoint

CREATE INDEX survey_questions_active_position_idx ON survey_questions (active, position);--> statement-breakpoint

CREATE TABLE survey_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES survey_questions(id) ON DELETE RESTRICT,
  label varchar(120) NOT NULL,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT survey_options_public_id_uidx UNIQUE (public_id),
  CONSTRAINT survey_options_label_chk CHECK (length(trim(label)) >= 2)
);--> statement-breakpoint

CREATE INDEX survey_options_question_position_idx ON survey_options (question_id, active, position);--> statement-breakpoint

CREATE TABLE survey_option_interest_weights (
  option_id uuid NOT NULL REFERENCES survey_options(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
  weight_millis integer NOT NULL,
  CONSTRAINT survey_option_interest_weights_pk PRIMARY KEY (option_id, interest_id),
  CONSTRAINT survey_option_weight_chk CHECK (weight_millis BETWEEN -1000 AND 1000)
);--> statement-breakpoint

CREATE TABLE user_survey_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES survey_questions(id) ON DELETE RESTRICT,
  option_id uuid NOT NULL REFERENCES survey_options(id) ON DELETE RESTRICT,
  answered_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_survey_answers_unique UNIQUE (user_id, question_id, option_id)
);--> statement-breakpoint

CREATE INDEX user_survey_answers_user_idx ON user_survey_answers (user_id, answered_at DESC);--> statement-breakpoint

CREATE TABLE user_interest_scores (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
  score_millis integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_interest_scores_pk PRIMARY KEY (user_id, interest_id),
  CONSTRAINT user_interest_scores_range_chk CHECK (score_millis BETWEEN -1000 AND 1000)
);--> statement-breakpoint

CREATE INDEX user_interest_scores_user_score_idx ON user_interest_scores (user_id, score_millis DESC);--> statement-breakpoint

CREATE TABLE recommendation_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type recommendation_entity_type NOT NULL,
  entity_public_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recommendation_feedback_unique UNIQUE (user_id, entity_type, entity_public_id)
);--> statement-breakpoint

CREATE INDEX recommendation_feedback_user_idx ON recommendation_feedback (user_id, created_at DESC);--> statement-breakpoint

INSERT INTO interest_categories (slug, name, position) VALUES
  ('sports', 'Spor', 10),
  ('culture', 'Kültür', 20),
  ('music', 'Müzik', 30),
  ('food', 'Yemek', 40),
  ('nature', 'Doğa', 50),
  ('technology', 'Teknoloji', 60),
  ('games', 'Oyun', 70),
  ('arts', 'Sanat', 80),
  ('social', 'Sosyal', 90),
  ('local-life', 'Yerel yaşam', 100);--> statement-breakpoint

INSERT INTO interests (category_id, slug, name, position)
SELECT c.id, v.slug, v.name, v.position
FROM interest_categories c
JOIN (
  VALUES
    ('sports', 'football', 'Futbol', 10),
    ('sports', 'outdoor-sports', 'Açık hava sporları', 20),
    ('culture', 'cinema', 'Sinema', 10),
    ('culture', 'theatre', 'Tiyatro', 20),
    ('music', 'live-music', 'Canlı müzik', 10),
    ('music', 'concerts', 'Konser', 20),
    ('food', 'food', 'Yemek', 10),
    ('food', 'coffee', 'Kahve', 20),
    ('nature', 'nature', 'Doğa', 10),
    ('nature', 'hiking', 'Doğa yürüyüşü', 20),
    ('technology', 'technology', 'Teknoloji', 10),
    ('games', 'games', 'Oyun', 10),
    ('arts', 'arts', 'Sanat', 10),
    ('social', 'meeting-people', 'Yeni insanlarla tanışmak', 10),
    ('social', 'community', 'Topluluk', 20),
    ('local-life', 'local-events', 'Yerel etkinlikler', 10)
) AS v(category_slug, slug, name, position) ON v.category_slug = c.slug;--> statement-breakpoint

INSERT INTO survey_questions (slug, version, prompt, help_text, kind, required, position) VALUES
  ('leisure', 1, 'Boş zamanlarında neler yapmaktan hoşlanırsın?', 'Birden fazla seçebilirsin.', 'multi_select', true, 10),
  ('weekend', 1, 'Hafta sonunu nasıl değerlendirmeyi seversin?', NULL, 'multi_select', true, 20),
  ('attractions', 1, 'Hangileri ilgini çeker?', NULL, 'multi_select', true, 30),
  ('meeting', 1, 'Yeni insanlarla hangi ortamlarda tanışmayı tercih edersin?', NULL, 'multi_select', false, 40),
  ('dislikes', 1, 'Hangileri ilgini çekmez?', 'Bu seçimler önerileri aşağı çeker.', 'multi_select', false, 50),
  ('local', 1, 'Yerel toplulukta neleri daha çok görmek istersin?', NULL, 'multi_select', true, 60);--> statement-breakpoint

INSERT INTO survey_options (question_id, label, position)
SELECT q.id, v.label, v.position
FROM survey_questions q
JOIN (
  VALUES
    ('leisure', 'Spor', 10),
    ('leisure', 'Sinema', 20),
    ('leisure', 'Konser', 30),
    ('leisure', 'Teknoloji', 40),
    ('leisure', 'Doğa', 50),
    ('leisure', 'Yemek', 60),
    ('leisure', 'Oyun', 70),
    ('leisure', 'Sanat', 80),
    ('weekend', 'Açık havada vakit', 10),
    ('weekend', 'Şehirde gezinmek', 20),
    ('weekend', 'Canlı müzik', 30),
    ('weekend', 'Yerel etkinlik', 40),
    ('weekend', 'Evde oyun / film', 50),
    ('attractions', 'Futbol', 10),
    ('attractions', 'Kahve sohbetleri', 20),
    ('attractions', 'Konser ve sahne', 30),
    ('attractions', 'Teknoloji buluşmaları', 40),
    ('attractions', 'Doğa yürüyüşü', 50),
    ('meeting', 'Grup etkinlikleri', 10),
    ('meeting', 'İşletme / kafe ortamı', 20),
    ('meeting', 'Açık hava aktiviteleri', 30),
    ('meeting', 'Konser ve festivaller', 40),
    ('dislikes', 'Futbol', 10),
    ('dislikes', 'Kalabalık konserler', 20),
    ('dislikes', 'Teknoloji', 30),
    ('dislikes', 'Doğa aktiviteleri', 40),
    ('local', 'Yerel etkinlikler', 10),
    ('local', 'Topluluk grupları', 20),
    ('local', 'Yemek ve kahve', 30),
    ('local', 'Spor karşılaşmaları', 40)
) AS v(question_slug, label, position) ON v.question_slug = q.slug AND q.version = 1;--> statement-breakpoint

INSERT INTO survey_option_interest_weights (option_id, interest_id, weight_millis)
SELECT o.id, i.id, v.weight
FROM (
  VALUES
    ('leisure', 'Spor', 'outdoor-sports', 700),
    ('leisure', 'Sinema', 'cinema', 800),
    ('leisure', 'Konser', 'concerts', 850),
    ('leisure', 'Teknoloji', 'technology', 900),
    ('leisure', 'Doğa', 'nature', 800),
    ('leisure', 'Yemek', 'food', 800),
    ('leisure', 'Oyun', 'games', 800),
    ('leisure', 'Sanat', 'arts', 800),
    ('weekend', 'Açık havada vakit', 'nature', 600),
    ('weekend', 'Şehirde gezinmek', 'local-events', 500),
    ('weekend', 'Canlı müzik', 'live-music', 800),
    ('weekend', 'Yerel etkinlik', 'local-events', 700),
    ('weekend', 'Evde oyun / film', 'games', 500),
    ('weekend', 'Evde oyun / film', 'cinema', 400),
    ('attractions', 'Futbol', 'football', 850),
    ('attractions', 'Kahve sohbetleri', 'coffee', 800),
    ('attractions', 'Konser ve sahne', 'concerts', 800),
    ('attractions', 'Teknoloji buluşmaları', 'technology', 850),
    ('attractions', 'Doğa yürüyüşü', 'hiking', 850),
    ('meeting', 'Grup etkinlikleri', 'community', 700),
    ('meeting', 'İşletme / kafe ortamı', 'coffee', 600),
    ('meeting', 'Açık hava aktiviteleri', 'outdoor-sports', 600),
    ('meeting', 'Konser ve festivaller', 'live-music', 700),
    ('dislikes', 'Futbol', 'football', -800),
    ('dislikes', 'Kalabalık konserler', 'concerts', -700),
    ('dislikes', 'Teknoloji', 'technology', -800),
    ('dislikes', 'Doğa aktiviteleri', 'nature', -700),
    ('local', 'Yerel etkinlikler', 'local-events', 700),
    ('local', 'Topluluk grupları', 'community', 700),
    ('local', 'Yemek ve kahve', 'food', 500),
    ('local', 'Yemek ve kahve', 'coffee', 500),
    ('local', 'Spor karşılaşmaları', 'football', 600)
) AS v(question_slug, label, interest_slug, weight)
JOIN survey_questions q ON q.slug = v.question_slug AND q.version = 1
JOIN survey_options o ON o.question_id = q.id AND o.label = v.label
JOIN interests i ON i.slug = v.interest_slug;
