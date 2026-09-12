ALTER TABLE "dm_conversations"
ADD COLUMN "event_id" uuid;
--> statement-breakpoint
ALTER TABLE "dm_conversations"
ADD CONSTRAINT "dm_conversations_event_id_events_id_fk"
FOREIGN KEY ("event_id") REFERENCES "public"."events"("id")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "dm_conversations"
DROP CONSTRAINT "dm_conversations_pair_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX "dm_conversations_pair_uidx"
ON "dm_conversations" USING btree ("user_low_id", "user_high_id")
WHERE "event_id" IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "dm_conversations_event_pair_uidx"
ON "dm_conversations" USING btree ("event_id", "user_low_id", "user_high_id")
WHERE "event_id" IS NOT NULL;
