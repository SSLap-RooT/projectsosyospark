ALTER TABLE user_profiles ADD COLUMN passport_visibility friend_list_visibility NOT NULL DEFAULT 'private';
--> statement-breakpoint
CREATE TABLE passport_stamp_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(80) NOT NULL UNIQUE,
  title varchar(120) NOT NULL,
  description varchar(500) NOT NULL,
  icon_key varchar(80) NOT NULL,
  category varchar(80) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE user_passport_stamps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stamp_definition_id uuid NOT NULL REFERENCES passport_stamp_definitions(id) ON DELETE RESTRICT,
  earned_at timestamptz NOT NULL,
  source_type varchar(80) NOT NULL,
  source_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_passport_stamps_user_definition_unique UNIQUE (user_id, stamp_definition_id)
);
--> statement-breakpoint
CREATE INDEX user_passport_stamps_definition_idx ON user_passport_stamps(stamp_definition_id);
--> statement-breakpoint
INSERT INTO passport_stamp_definitions (code, title, description, icon_key, category, sort_order) VALUES
 ('first_event', 'İLK ADIM', 'İlk doğrulanmış etkinlik katılımın.', 'calendar', 'participation', 10),
 ('events_5', 'SOSYAL 5', '5 farklı etkinlikte doğrulanmış katılım.', 'star', 'participation', 20),
 ('events_10', 'SOSYAL 10', '10 farklı etkinlikte doğrulanmış katılım.', 'award', 'participation', 30),
 ('first_group', 'TOPLULUĞA KATILDIM', 'Onaylanmış bir toplulukta gerçek üyelik.', 'groups', 'community', 40),
 ('first_hosted_event', 'ORGANİZATÖR', 'Bireysel organizatörü olduğun ilk tamamlanmış etkinlik.', 'calendar', 'organizer', 50);