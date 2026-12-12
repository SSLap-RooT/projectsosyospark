-- Optional Google Play checkout is separate from existing iyzico payment intents.
-- Existing web payment contracts and provider enums are unchanged.
CREATE TABLE mobile_store_checkouts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 product_key text NOT NULL,
 product_id text NOT NULL,
 account_binding char(64) NOT NULL,
 organization_profile_id uuid REFERENCES organization_profiles(id) ON DELETE RESTRICT,
 plan_id uuid REFERENCES premium_plans(id) ON DELETE RESTRICT,
 duration_days integer,
 quantity integer,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 hour'),
 CONSTRAINT mobile_store_checkout_product CHECK (
   (product_key IN ('premium_monthly','premium_yearly') AND plan_id IS NOT NULL AND duration_days > 0 AND quantity IS NULL AND organization_profile_id IS NULL)
   OR (product_key IN ('participation_1','participation_3','participation_5','participation_10') AND plan_id IS NULL AND duration_days IS NULL AND organization_profile_id IS NOT NULL AND quantity IN (1,3,5,10))
 )
);
CREATE INDEX mobile_store_checkouts_user_idx ON mobile_store_checkouts(user_id, created_at);
--> statement-breakpoint
CREATE TABLE mobile_store_purchases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 checkout_id uuid NOT NULL UNIQUE REFERENCES mobile_store_checkouts(id) ON DELETE RESTRICT,
 token_hash char(64) NOT NULL UNIQUE,
 token_ciphertext text NOT NULL,
 order_id text NOT NULL UNIQUE,
 amount_kurus bigint NOT NULL,
 currency char(3) NOT NULL DEFAULT 'TRY' CHECK (currency = 'TRY'),
 is_test boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','refunded','manual_review')),
 ledger_transaction_id uuid REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
 reversal_transaction_id uuid REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
 subscription_id uuid REFERENCES user_premium_subscriptions(id) ON DELETE RESTRICT,
 entitlement_starts_at timestamptz,
 entitlement_ends_at timestamptz,
 consumed_at timestamptz,
 last_checked_at timestamptz,
 refunded_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT mobile_store_paid_receipt CHECK ((is_test AND amount_kurus = 0 AND ledger_transaction_id IS NULL) OR (NOT is_test AND amount_kurus > 0 AND ledger_transaction_id IS NOT NULL))
);
CREATE INDEX mobile_store_purchases_reconcile_idx ON mobile_store_purchases(last_checked_at, created_at) WHERE status = 'completed';
--> statement-breakpoint
ALTER TABLE user_premium_subscriptions ADD COLUMN store_purchase_id uuid UNIQUE REFERENCES mobile_store_purchases(id) ON DELETE RESTRICT;
ALTER TABLE user_premium_subscriptions DROP CONSTRAINT user_premium_subscriptions_grant_source_chk;
ALTER TABLE user_premium_subscriptions ADD CONSTRAINT user_premium_subscriptions_grant_source_chk CHECK (
 (grant_source = 'purchase' AND purchase_ledger_transaction_id IS NOT NULL AND granted_by_user_id IS NULL AND store_purchase_id IS NULL)
 OR (grant_source = 'admin' AND purchase_ledger_transaction_id IS NULL AND store_purchase_id IS NULL)
 OR (grant_source = 'google_play' AND store_purchase_id IS NOT NULL AND granted_by_user_id IS NULL)
);
--> statement-breakpoint
ALTER TABLE participation_movements ADD COLUMN store_purchase_id uuid REFERENCES mobile_store_purchases(id) ON DELETE RESTRICT;
ALTER TABLE participation_movements ADD COLUMN boost_id uuid UNIQUE REFERENCES boosted_posts(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX participation_movements_store_purchase_idx ON participation_movements(store_purchase_id) WHERE type = 'PURCHASE';
ALTER TABLE participation_movements DROP CONSTRAINT participation_movements_check;
ALTER TABLE participation_movements ADD CONSTRAINT participation_movements_check CHECK (
 (type = 'PURCHASE' AND reservation_id IS NULL AND boost_id IS NULL AND
   ((payment_id IS NOT NULL AND store_purchase_id IS NULL) OR (payment_id IS NULL AND store_purchase_id IS NOT NULL)))
 OR (type <> 'PURCHASE' AND reservation_id IS NOT NULL AND auction_id IS NOT NULL AND store_purchase_id IS NULL AND boost_id IS NULL)
 OR (type = 'CONSUME' AND reservation_id IS NULL AND auction_id IS NULL AND payment_id IS NULL AND store_purchase_id IS NOT NULL AND boost_id IS NULL)
 OR (type = 'CONSUME' AND reservation_id IS NULL AND auction_id IS NULL AND payment_id IS NULL AND store_purchase_id IS NULL AND boost_id IS NOT NULL)
);
CREATE OR REPLACE FUNCTION participation_credit_purchase() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.type = 'PURCHASE' THEN
  IF NEW.store_purchase_id IS NOT NULL THEN
   IF NEW.payment_id IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM mobile_store_purchases p JOIN mobile_store_checkouts c ON c.id = p.checkout_id
    WHERE p.id = NEW.store_purchase_id AND p.status = 'completed'
      AND c.organization_profile_id = NEW.organization_profile_id AND c.quantity = NEW.quantity
   ) THEN RAISE EXCEPTION 'PARTICIPATION_VERIFIED_PAYMENT_REQUIRED'; END IF;
  ELSE
   IF NOT EXISTS (SELECT 1 FROM payment_intents p WHERE p.id = NEW.payment_id
    AND p.purpose = 'participation_purchase' AND p.status = 'succeeded'
    AND p.organization_profile_id = NEW.organization_profile_id
    AND (p.product_snapshot->>'quantity')::integer = NEW.quantity
    AND p.amount_kurus = NEW.quantity::bigint * 10000) THEN
    RAISE EXCEPTION 'PARTICIPATION_VERIFIED_PAYMENT_REQUIRED';
   END IF;
  END IF;
  UPDATE participation_accounts SET available_credits = available_credits + NEW.quantity, updated_at = now()
    WHERE organization_profile_id = NEW.organization_profile_id;
 ELSIF NEW.boost_id IS NOT NULL THEN
  IF NEW.type <> 'CONSUME' OR NOT EXISTS (
   SELECT 1 FROM boosted_posts b JOIN organization_profiles p ON p.organization_id = b.organization_id
   WHERE b.id = NEW.boost_id AND p.id = NEW.organization_profile_id AND b.active
     AND b.participation_cost = NEW.quantity
     AND b.participation_cost = CASE b.package_type WHEN '1_day' THEN 10 WHEN '7_days' THEN 50 ELSE 0 END
  ) THEN RAISE EXCEPTION 'PARTICIPATION_BOOST_INVALID'; END IF;
  UPDATE participation_accounts SET available_credits = available_credits - NEW.quantity, updated_at = now()
    WHERE organization_profile_id = NEW.organization_profile_id AND available_credits >= NEW.quantity;
  IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_PARTICIPATION_CREDITS'; END IF;
 ELSIF NEW.store_purchase_id IS NOT NULL THEN
  IF NEW.type <> 'CONSUME' OR NOT EXISTS (
   SELECT 1 FROM mobile_store_purchases p JOIN mobile_store_checkouts c ON c.id = p.checkout_id
   WHERE p.id = NEW.store_purchase_id AND p.status IN ('refunded','manual_review')
     AND c.organization_profile_id = NEW.organization_profile_id
     AND (SELECT coalesce(sum(m.quantity),0) FROM participation_movements m
       WHERE m.store_purchase_id = p.id AND m.type = 'CONSUME') <= c.quantity
  ) THEN RAISE EXCEPTION 'PARTICIPATION_REFUND_INVALID'; END IF;
  UPDATE participation_accounts SET available_credits = available_credits - NEW.quantity, updated_at = now()
    WHERE organization_profile_id = NEW.organization_profile_id AND available_credits >= NEW.quantity;
  IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_PARTICIPATION_CREDITS'; END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TABLE mobile_store_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 purchase_id uuid NOT NULL REFERENCES mobile_store_purchases(id) ON DELETE RESTRICT,
 event_type text NOT NULL CHECK (event_type IN ('granted','consumed','refunded','manual_review','credits_recovered','partial_refund')),
 metadata jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(purchase_id, event_type)
);
CREATE FUNCTION mobile_store_evidence_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 RAISE EXCEPTION 'STORE_EVIDENCE_IMMUTABLE';
END $$;
CREATE TRIGGER mobile_store_checkouts_immutable BEFORE UPDATE OR DELETE ON mobile_store_checkouts FOR EACH ROW EXECUTE FUNCTION mobile_store_evidence_immutable();
CREATE TRIGGER mobile_store_events_immutable BEFORE UPDATE OR DELETE ON mobile_store_events FOR EACH ROW EXECUTE FUNCTION mobile_store_evidence_immutable();
CREATE FUNCTION mobile_store_purchase_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'STORE_EVIDENCE_IMMUTABLE'; END IF;
 IF NEW.checkout_id IS DISTINCT FROM OLD.checkout_id OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
  OR NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.amount_kurus IS DISTINCT FROM OLD.amount_kurus
  OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.is_test IS DISTINCT FROM OLD.is_test
  OR NEW.ledger_transaction_id IS DISTINCT FROM OLD.ledger_transaction_id
  OR NEW.created_at IS DISTINCT FROM OLD.created_at
  OR (OLD.status <> 'completed' AND NEW.status IS DISTINCT FROM OLD.status
    AND NOT (OLD.status = 'manual_review' AND NEW.status = 'refunded'))
 THEN RAISE EXCEPTION 'STORE_EVIDENCE_IMMUTABLE'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mobile_store_purchase_guard_trg BEFORE UPDATE OR DELETE ON mobile_store_purchases FOR EACH ROW EXECUTE FUNCTION mobile_store_purchase_guard();
--> statement-breakpoint
-- Recover already-spent chargebacks from future rights purchases. No reservation
-- is removed and no projection can become negative. Purchases of any provider use
-- the same append-only movements, and unaffected organizations take no extra action.
CREATE FUNCTION mobile_store_recover_refund_debt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE debt record; available integer; recover integer;
BEGIN
 IF NEW.type NOT IN ('PURCHASE','RELEASE') THEN RETURN NEW; END IF;
 FOR debt IN SELECT p.id, c.quantity - coalesce((SELECT sum(m.quantity) FROM participation_movements m
    WHERE m.store_purchase_id = p.id AND m.type = 'CONSUME'),0) AS owed
   FROM mobile_store_purchases p JOIN mobile_store_checkouts c ON c.id = p.checkout_id
   WHERE c.organization_profile_id = NEW.organization_profile_id AND p.status = 'manual_review'
   ORDER BY p.created_at FOR UPDATE OF p
 LOOP
  SELECT available_credits INTO available FROM participation_accounts WHERE organization_profile_id = NEW.organization_profile_id FOR UPDATE;
  recover := least(debt.owed, available);
  IF recover > 0 THEN
   INSERT INTO participation_movements(organization_profile_id, quantity, type, reason, store_purchase_id, reference)
    VALUES (NEW.organization_profile_id, recover, 'CONSUME', 'google_play_refund_recovery', debt.id, 'STORE_RECOVER:' || NEW.id || ':' || debt.id);
  END IF;
  IF recover = debt.owed THEN
   UPDATE mobile_store_purchases SET status = 'refunded' WHERE id = debt.id;
   INSERT INTO mobile_store_events(purchase_id,event_type) VALUES (debt.id,'credits_recovered') ON CONFLICT DO NOTHING;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
-- PostgreSQL orders equal-timing triggers by name: credit first, debt recovery next.
CREATE TRIGGER participation_store_refund_debt_trg AFTER INSERT ON participation_movements FOR EACH ROW EXECUTE FUNCTION mobile_store_recover_refund_debt();
