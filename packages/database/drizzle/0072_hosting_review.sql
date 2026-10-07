-- Separate process approval never follows implicitly from event approval.
-- Existing rounds retain their bids, statuses and financial history; new submissions
-- to existing active rounds require an explicit review after this migration.
ALTER TABLE event_auctions
  ADD COLUMN approval_status varchar(30) NOT NULL DEFAULT 'pending_approval',
  ADD COLUMN approval_reason varchar(1000),
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN reviewed_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT event_auctions_approval_status_chk CHECK (
    approval_status IN ('pending_approval', 'approved', 'changes_requested', 'rejected')
  );

-- A correction request is distinct from a rejection and can be edited and resubmitted.
ALTER TYPE promo_campaign_status ADD VALUE IF NOT EXISTS 'changes_requested';
