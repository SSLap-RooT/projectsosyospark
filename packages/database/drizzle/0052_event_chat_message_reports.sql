ALTER TYPE "moderation_target_type" ADD VALUE 'dm_message';
--> statement-breakpoint
ALTER TABLE "moderation_reports"
ADD COLUMN "evidence_json" jsonb;
