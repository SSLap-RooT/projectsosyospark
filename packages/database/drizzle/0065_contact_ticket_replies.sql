ALTER TABLE contact_tickets ALTER COLUMN email DROP NOT NULL;
ALTER TABLE contact_tickets ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
UPDATE contact_tickets SET updated_at = created_at;
CREATE INDEX contact_tickets_owner_idx ON contact_tickets(user_id, public_id);
--> statement-breakpoint
CREATE TABLE contact_ticket_replies (
  public_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_public_id uuid NOT NULL REFERENCES contact_tickets(public_id) ON DELETE RESTRICT,
  author_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  from_admin boolean NOT NULL,
  body varchar(8000) NOT NULL CHECK (length(trim(body)) > 0),
  idempotency_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contact_ticket_replies_attempt_unique UNIQUE(author_user_id, idempotency_key)
);
CREATE INDEX contact_ticket_replies_thread_idx ON contact_ticket_replies(ticket_public_id, created_at, public_id);
