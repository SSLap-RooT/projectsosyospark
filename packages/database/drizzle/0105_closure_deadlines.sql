-- The response deadline runs from receipt. There is no separate waiting period after approval.
DO $$
DECLARE previous_rule name;
BEGIN
 SELECT conname INTO STRICT previous_rule FROM pg_constraint
 WHERE conrelid='account_closures'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%erase_at%' AND pg_get_constraintdef(oid) LIKE '%decided_at%'
 AND pg_get_constraintdef(oid) LIKE '%interval%';
 EXECUTE format('ALTER TABLE account_closures DROP CONSTRAINT %I',previous_rule);
END $$;
--> statement-breakpoint
ALTER TABLE account_closures
 ADD COLUMN rejection_reason varchar(800),
 ADD COLUMN response_reference varchar(100),
 ADD COLUMN recipient_review varchar(100),
 ADD COLUMN reply_due_at timestamptz;
UPDATE account_closures SET reply_due_at=requested_at+interval '720 hours',
 erase_at=CASE WHEN status='approved' THEN decided_at ELSE erase_at END;
ALTER TABLE account_closures
 ALTER COLUMN reply_due_at SET NOT NULL,
 ADD CONSTRAINT closure_deadline_from_receipt CHECK(reply_due_at=requested_at+interval '720 hours'),
 ADD CONSTRAINT closure_no_grace_period CHECK(status<>'approved' OR erase_at=decided_at),
 ADD CONSTRAINT closure_reasoned_refusal CHECK(status<>'rejected' OR
   (rejection_reason IS NOT NULL AND length(trim(rejection_reason))>=15)) NOT VALID;
CREATE INDEX closure_response_queue ON account_closures(reply_due_at) WHERE status='pending';
ALTER TABLE account_preservation_orders ADD COLUMN legal_basis varchar(400);
ALTER TABLE account_preservation_orders ADD CONSTRAINT preservation_justification
 CHECK(legal_basis IS NOT NULL AND length(trim(legal_basis))>=15) NOT VALID;
--> statement-breakpoint
-- Evidence of disposal contains no message, email, address or storage key.
CREATE TABLE account_disposal_records (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 closure_id uuid,
 operation text NOT NULL CHECK(operation IN ('account_cleared','media_deleted','preserved_copy_deleted')),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX account_disposal_record_date ON account_disposal_records(recorded_at);
CREATE FUNCTION record_account_disposal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='account_closures' THEN
   INSERT INTO account_disposal_records(closure_id,operation) VALUES(NEW.id,'account_cleared');
 ELSIF TG_TABLE_NAME='account_media_cleanup' THEN
   INSERT INTO account_disposal_records(operation) VALUES('media_deleted');
 ELSE
   INSERT INTO account_disposal_records(operation) VALUES('preserved_copy_deleted');
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER record_account_erasure AFTER UPDATE OF status ON account_closures
 FOR EACH ROW WHEN (NEW.status='erased' AND OLD.status<>'erased') EXECUTE FUNCTION record_account_disposal();
CREATE TRIGGER record_media_deletion AFTER DELETE ON account_media_cleanup FOR EACH ROW EXECUTE FUNCTION record_account_disposal();
CREATE TRIGGER record_protected_copy_deletion AFTER DELETE ON account_preserved_inbox FOR EACH ROW EXECUTE FUNCTION record_account_disposal();
--> statement-breakpoint
CREATE FUNCTION protect_disposal_log() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP<>'DELETE' OR OLD.recorded_at + interval '3 years' > now() THEN
   RAISE EXCEPTION 'DISPOSAL_LOG_PROTECTED';
 END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER protect_disposal_record BEFORE UPDATE OR DELETE ON account_disposal_records
 FOR EACH ROW EXECUTE FUNCTION protect_disposal_log();
CREATE TRIGGER protect_disposal_history BEFORE TRUNCATE ON account_disposal_records
 FOR EACH STATEMENT EXECUTE FUNCTION protect_disposal_log();
--> statement-breakpoint
CREATE TABLE closure_review_alerts (
 closure_id uuid NOT NULL REFERENCES account_closures(id) ON DELETE CASCADE,
 reviewer uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 stage text NOT NULL CHECK(stage IN ('received','week','day','overdue')),
 PRIMARY KEY(closure_id,reviewer,stage)
);
