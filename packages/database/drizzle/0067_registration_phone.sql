ALTER TABLE users ADD COLUMN phone varchar(16);
--> statement-breakpoint
ALTER TABLE users ADD CONSTRAINT users_phone_e164_check
  CHECK (phone IS NULL OR phone ~ '^\+[1-9][0-9]{7,14}$');
