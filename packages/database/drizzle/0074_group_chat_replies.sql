ALTER TABLE group_channel_messages
  ADD COLUMN reply_to_message_id uuid;
--> statement-breakpoint
ALTER TABLE group_channel_messages
  ADD CONSTRAINT group_channel_messages_reply_to_message_id_fk
  FOREIGN KEY (reply_to_message_id)
  REFERENCES group_channel_messages(id)
  ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX group_channel_messages_reply_idx
  ON group_channel_messages (reply_to_message_id);
