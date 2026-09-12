CREATE TYPE "event_type" AS ENUM ('scheduled', 'instant');

ALTER TABLE "events"
  ADD COLUMN "event_type" "event_type" DEFAULT 'scheduled' NOT NULL;

ALTER TABLE "events" DROP CONSTRAINT "events_time_order_chk";
ALTER TABLE "events" DROP CONSTRAINT "events_registration_deadline_chk";

ALTER TABLE "events" ADD CONSTRAINT "events_time_order_chk" CHECK (
  ("event_type" = 'scheduled' AND "ends_at" > "starts_at")
  OR ("event_type" = 'instant' AND "ends_at" >= "starts_at")
);

ALTER TABLE "events" ADD CONSTRAINT "events_registration_deadline_chk" CHECK (
  ("event_type" = 'scheduled' AND "registration_deadline" <= "starts_at")
  OR ("event_type" = 'instant' AND "registration_deadline" = "ends_at")
);
