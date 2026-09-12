CREATE TYPE badge_category AS ENUM (
  'event',
  'community',
  'social',
  'campaign'
);--> statement-breakpoint

CREATE TABLE badge_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar(80) NOT NULL,
  category badge_category NOT NULL,
  name_tr varchar(80) NOT NULL,
  name_en varchar(80) NOT NULL,
  name_de varchar(80) NOT NULL,
  description_tr varchar(240) NOT NULL,
  description_en varchar(240) NOT NULL,
  description_de varchar(240) NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT badge_definitions_slug_uidx UNIQUE (slug)
);--> statement-breakpoint

CREATE TABLE user_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id uuid NOT NULL REFERENCES badge_definitions(id) ON DELETE RESTRICT,
  earned_at timestamptz NOT NULL DEFAULT now(),
  source varchar(80) NOT NULL,
  reason_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT user_badges_user_badge_uidx UNIQUE (user_id, badge_id)
);--> statement-breakpoint

CREATE INDEX user_badges_user_earned_idx
  ON user_badges (user_id, earned_at DESC, id DESC);--> statement-breakpoint

INSERT INTO badge_definitions (
  slug, category, name_tr, name_en, name_de,
  description_tr, description_en, description_de, sort_order
) VALUES
  (
    'first_event', 'event',
    'İlk Etkinlik', 'First Event', 'Erste Veranstaltung',
    'İlk etkinlik check-in’ini tamamladın.',
    'You completed your first event check-in.',
    'Du hast deinen ersten Event-Check-in abgeschlossen.',
    10
  ),
  (
    'five_events', 'event',
    '5 Etkinlik', '5 Events', '5 Veranstaltungen',
    '5 etkinlikte check-in yaptın.',
    'You checked in at 5 events.',
    'Du hast dich bei 5 Veranstaltungen eingecheckt.',
    20
  ),
  (
    'ten_events', 'event',
    '10 Etkinlik', '10 Events', '10 Veranstaltungen',
    '10 etkinlikte check-in yaptın.',
    'You checked in at 10 events.',
    'Du hast dich bei 10 Veranstaltungen eingecheckt.',
    30
  ),
  (
    'first_group', 'community',
    'İlk Grubum', 'First Group', 'Erste Gruppe',
    'İlk grubuna katıldın veya ilk grubunu kurdun.',
    'You joined or created your first group.',
    'Du bist deiner ersten Gruppe beigetreten oder hast sie gegründet.',
    40
  ),
  (
    'group_founder', 'community',
    'Grup Kurucusu', 'Group Founder', 'Gruppengründer',
    'Bir grup kurdun.',
    'You founded a group.',
    'Du hast eine Gruppe gegründet.',
    50
  ),
  (
    'active_community', 'community',
    'Aktif Topluluk Üyesi', 'Active Community Member', 'Aktives Community-Mitglied',
    'En az 3 aktif grup üyeliğin var.',
    'You have at least 3 active group memberships.',
    'Du hast mindestens 3 aktive Gruppenmitgliedschaften.',
    60
  ),
  (
    'first_friendship', 'social',
    'İlk Arkadaşlık', 'First Friendship', 'Erste Freundschaft',
    'İlk arkadaşlığını kurdun.',
    'You made your first friendship.',
    'Du hast deine erste Freundschaft geschlossen.',
    70
  ),
  (
    'first_campaign_redeem', 'campaign',
    'İlk Kampanya Kullanımı', 'First Campaign Use', 'Erste Kampagnennutzung',
    'İlk kampanya kodunu kullandın.',
    'You redeemed your first campaign code.',
    'Du hast deinen ersten Kampagnencode eingelöst.',
    80
  ),
  (
    'campaign_explorer', 'campaign',
    'Kampanya Kaşifi', 'Campaign Explorer', 'Kampagnenentdecker',
    'Bir kampanyaya katıldın.',
    'You joined a campaign.',
    'Du bist einer Kampagne beigetreten.',
    90
  );--> statement-breakpoint

CREATE TYPE organization_announcement_status AS ENUM (
  'draft',
  'published',
  'archived'
);--> statement-breakpoint

CREATE TABLE organization_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title varchar(120) NOT NULL,
  body varchar(4000) NOT NULL,
  status organization_announcement_status NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT organization_announcements_public_id_uidx UNIQUE (public_id)
);--> statement-breakpoint

CREATE INDEX organization_announcements_org_status_idx
  ON organization_announcements (organization_id, status, published_at DESC, id DESC);--> statement-breakpoint

CREATE INDEX organization_announcements_org_updated_idx
  ON organization_announcements (organization_id, updated_at DESC, id DESC);
