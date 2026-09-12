CREATE TYPE event_attendance_level AS ENUM ('self_present', 'verified');--> statement-breakpoint

CREATE TYPE event_verification_source AS ENUM (
  'none',
  'event_qr',
  'event_code',
  'organizer',
  'ticket_scan'
);--> statement-breakpoint

CREATE TYPE event_attendance_mode AS ENUM (
  'self_present',
  'event_code',
  'organizer',
  'ticket'
);--> statement-breakpoint

CREATE TYPE event_check_in_session_kind AS ENUM ('ticket_scan', 'shared_code');--> statement-breakpoint

ALTER TABLE events
  ADD COLUMN attendance_mode event_attendance_mode NOT NULL DEFAULT 'self_present';--> statement-breakpoint

ALTER TABLE event_check_in_sessions
  ADD COLUMN kind event_check_in_session_kind NOT NULL DEFAULT 'ticket_scan',
  ADD COLUMN code_hash varchar(128);--> statement-breakpoint

CREATE UNIQUE INDEX event_check_in_sessions_open_shared_code_uidx
  ON event_check_in_sessions (event_id)
  WHERE kind = 'shared_code' AND closed_at IS NULL;--> statement-breakpoint

ALTER TABLE event_check_ins
  ALTER COLUMN ticket_id DROP NOT NULL,
  ALTER COLUMN check_in_session_id DROP NOT NULL,
  ADD COLUMN attendance_level event_attendance_level NOT NULL DEFAULT 'verified',
  ADD COLUMN verification_source event_verification_source NOT NULL DEFAULT 'ticket_scan',
  ADD COLUMN self_present_at timestamptz,
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN verified_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL;--> statement-breakpoint

UPDATE event_check_ins
SET
  attendance_level = 'verified',
  verification_source = 'ticket_scan',
  self_present_at = coalesce(self_present_at, checked_in_at),
  verified_at = coalesce(verified_at, checked_in_at);--> statement-breakpoint

DROP INDEX IF EXISTS event_check_ins_ticket_uidx;--> statement-breakpoint

CREATE UNIQUE INDEX event_check_ins_ticket_uidx
  ON event_check_ins (ticket_id)
  WHERE ticket_id IS NOT NULL;--> statement-breakpoint

CREATE INDEX event_check_ins_event_level_idx
  ON event_check_ins (event_id, attendance_level);--> statement-breakpoint

INSERT INTO badge_definitions (
  slug, category, name_tr, name_en, name_de,
  description_tr, description_en, description_de, sort_order
)
VALUES (
  'verified_attendee', 'event',
  'Doğrulanmış Katılımcı', 'Verified Attendee', 'Bestätigter Teilnehmer',
  'Katılımın QR, kod, bilet veya organizatör ile doğrulandı.',
  'Your attendance was verified by QR, code, ticket, or organizer.',
  'Deine Teilnahme wurde per QR, Code, Ticket oder Organisator bestätigt.',
  35
)
ON CONFLICT (slug) DO NOTHING;--> statement-breakpoint

UPDATE badge_definitions
SET
  description_tr = 'Bir etkinlikte Buradayım dedin veya katılımın doğrulandı.',
  description_en = 'You marked yourself present at an event or your attendance was verified.',
  description_de = 'Du hast bei einer Veranstaltung „Ich bin da“ gesagt oder deine Teilnahme wurde bestätigt.'
WHERE slug = 'first_event';--> statement-breakpoint

UPDATE badge_definitions
SET
  description_tr = '5 etkinlikte bulundun (Buradayım veya doğrulanmış katılım).',
  description_en = 'You were present at 5 events (I’m here or verified attendance).',
  description_de = 'Du warst bei 5 Veranstaltungen dabei („Ich bin da“ oder bestätigt).'
WHERE slug = 'five_events';--> statement-breakpoint

UPDATE badge_definitions
SET
  description_tr = '10 etkinlikte bulundun (Buradayım veya doğrulanmış katılım).',
  description_en = 'You were present at 10 events (I’m here or verified attendance).',
  description_de = 'Du warst bei 10 Veranstaltungen dabei („Ich bin da“ oder bestätigt).'
WHERE slug = 'ten_events';
