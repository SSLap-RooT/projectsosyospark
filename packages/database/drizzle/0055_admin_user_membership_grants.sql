ALTER TABLE user_premium_subscriptions
  ALTER COLUMN purchase_ledger_transaction_id DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE user_premium_subscriptions
  ADD COLUMN grant_source varchar(32) NOT NULL DEFAULT 'purchase',
  ADD COLUMN granted_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN grant_reason varchar(1000);
--> statement-breakpoint
ALTER TABLE user_premium_subscriptions
  ADD CONSTRAINT user_premium_subscriptions_grant_source_chk
  CHECK (
    (grant_source = 'purchase' AND purchase_ledger_transaction_id IS NOT NULL AND granted_by_user_id IS NULL)
    -- PremiumService requires an actor on creation; historical grants survive actor deletion.
    OR (grant_source = 'admin' AND purchase_ledger_transaction_id IS NULL)
  );
