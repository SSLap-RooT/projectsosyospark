ALTER TYPE "moderation_target_type" ADD VALUE 'group_chat_message';
--> statement-breakpoint
ALTER TABLE "dm_messages"
ADD COLUMN "deleted_at" timestamptz,
ADD COLUMN "deleted_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;