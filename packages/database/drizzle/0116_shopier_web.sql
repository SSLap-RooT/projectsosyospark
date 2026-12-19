-- Web catalog only. Store SKUs and previously issued payment snapshots are unchanged.
CREATE TABLE shopier_products (
  sku varchar(16) PRIMARY KEY,
  quantity integer UNIQUE,
  price_kurus bigint,
  product_id varchar(40) UNIQUE,
  creation_started_at timestamptz,
  creating boolean NOT NULL DEFAULT false,
  synced_at timestamptz,
  CHECK ((quantity IS NULL AND sku IN ('monthly','yearly') AND price_kurus IS NULL)
    OR (quantity IS NOT NULL AND quantity IN (1,3,5,10) AND sku = 'rights-' || quantity
        AND price_kurus IS NOT NULL AND price_kurus BETWEEN 1 AND 9999999999))
);
INSERT INTO shopier_products(sku,quantity,price_kurus) VALUES
('rights-1',1,10000),('rights-3',3,30000),('rights-5',5,50000),('rights-10',10,100000),
('monthly',NULL,NULL),('yearly',NULL,NULL);
CREATE INDEX shopier_pending_idx ON payment_intents(created_at)
  WHERE provider='shopier' AND status='pending';
-- Product snapshots and resolved reservations are immutable audit evidence.
CREATE OR REPLACE FUNCTION direct_purchase_snapshot_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF TG_OP = 'UPDATE' AND OLD.purpose IN ('participation_purchase','premium_purchase','ad_purchase') THEN
    IF NEW.provider IS DISTINCT FROM OLD.provider
      OR (OLD.provider='shopier' AND NEW.provider_reference IS DISTINCT FROM OLD.provider_reference)
      OR NEW.purpose IS DISTINCT FROM OLD.purpose OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.organization_profile_id IS DISTINCT FROM OLD.organization_profile_id
      OR NEW.amount_kurus IS DISTINCT FROM OLD.amount_kurus OR NEW.currency IS DISTINCT FROM OLD.currency
      OR NEW.product_snapshot IS DISTINCT FROM OLD.product_snapshot THEN
      RAISE EXCEPTION 'PURCHASE_SNAPSHOT_IMMUTABLE';
    END IF;
    IF OLD.status = 'succeeded' AND (NEW.status <> 'succeeded'
      OR NEW.ledger_transaction_id IS DISTINCT FROM OLD.ledger_transaction_id
      OR NEW.provider_payment_id IS DISTINCT FROM OLD.provider_payment_id) THEN
      RAISE EXCEPTION 'PURCHASE_SETTLEMENT_IMMUTABLE';
    END IF;
  END IF;
  IF NEW.purpose = 'participation_purchase' AND (
    NEW.organization_profile_id IS NULL OR NEW.product_snapshot IS NULL
    OR coalesce(NEW.product_snapshot->>'quantity', '') NOT IN ('1','3','5','10')
    OR (NEW.provider <> 'shopier' AND NEW.amount_kurus <> (NEW.product_snapshot->>'quantity')::bigint * 10000)
    OR (NEW.provider = 'shopier' AND (
      NEW.amount_kurus::text IS DISTINCT FROM NEW.product_snapshot->>'priceKurus'
      OR (TG_OP='INSERT' AND NOT EXISTS (SELECT 1 FROM shopier_products s
        WHERE s.quantity::text=NEW.product_snapshot->>'quantity' AND s.price_kurus=NEW.amount_kurus
          AND s.product_id=NEW.product_snapshot->>'productId'))))
  ) THEN RAISE EXCEPTION 'PARTICIPATION_PACKAGE_INVALID'; END IF;
  RETURN NEW;
END $$;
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
    AND ((p.provider <> 'shopier' AND p.amount_kurus = NEW.quantity::bigint * 10000)
      OR (p.provider='shopier' AND p.amount_kurus::text=p.product_snapshot->>'priceKurus'
          AND p.provider_payment_id IS NOT NULL AND p.ledger_transaction_id IS NOT NULL))) THEN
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
