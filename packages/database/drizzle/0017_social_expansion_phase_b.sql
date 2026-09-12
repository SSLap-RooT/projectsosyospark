ALTER TYPE "public"."notification_type" ADD VALUE IF NOT EXISTS 'event_reminder';--> statement-breakpoint

CREATE INDEX IF NOT EXISTS event_participations_user_active_idx
  ON event_participations (user_id, status)
  WHERE status IN ('confirmed', 'checked_in');--> statement-breakpoint

CREATE INDEX IF NOT EXISTS events_published_starts_idx
  ON events (starts_at)
  WHERE status = 'published';
