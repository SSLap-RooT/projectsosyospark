CREATE TABLE chat_blocked_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  locale varchar(8) NOT NULL DEFAULT 'tr',
  term varchar(64) NOT NULL,
  normalized_term varchar(64) NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX chat_blocked_terms_public_id_uidx ON chat_blocked_terms (public_id);--> statement-breakpoint
CREATE UNIQUE INDEX chat_blocked_terms_locale_normalized_uidx ON chat_blocked_terms (locale, normalized_term);--> statement-breakpoint
CREATE INDEX chat_blocked_terms_active_idx ON chat_blocked_terms (active);--> statement-breakpoint

CREATE TABLE chat_send_cooldowns (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_sent_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE TABLE chat_safety_metrics (
  day date NOT NULL,
  code varchar(64) NOT NULL,
  hits integer NOT NULL DEFAULT 0
);--> statement-breakpoint

CREATE UNIQUE INDEX chat_safety_metrics_day_code_uidx ON chat_safety_metrics (day, code);--> statement-breakpoint

INSERT INTO chat_blocked_terms (locale, term, normalized_term) VALUES
  ('tr', 'siktir', 'siktir'),
  ('tr', 'sikeyim', 'sikeyim'),
  ('tr', 'orospu', 'orospu'),
  ('tr', 'piç', 'pic'),
  ('tr', 'yarrak', 'yarak'),
  ('tr', 'amk', 'amk'),
  ('tr', 'amına', 'amina'),
  ('tr', 'götveren', 'gotveren'),
  ('tr', 'pezevenk', 'pezevenk'),
  ('tr', 'gavat', 'gavat'),
  ('tr', 'şerefsiz', 'serefsiz');
