-- Product snapshots and resolved reservations are immutable audit evidence.
CREATE FUNCTION direct_purchase_snapshot_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF TG_OP = 'UPDATE' AND OLD.purpose IN ('participation_purchase','premium_purchase','ad_purchase') THEN
    IF NEW.purpose IS DISTINCT FROM OLD.purpose OR NEW.user_id IS DISTINCT FROM OLD.user_id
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
    OR NEW.amount_kurus <> (NEW.product_snapshot->>'quantity')::bigint * 10000
  ) THEN RAISE EXCEPTION 'PARTICIPATION_PACKAGE_INVALID'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER direct_purchase_snapshot_guard_trg BEFORE INSERT OR UPDATE ON payment_intents
  FOR EACH ROW EXECUTE FUNCTION direct_purchase_snapshot_guard();

CREATE FUNCTION participation_reservation_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'PARTICIPATION_RESERVATION_IMMUTABLE'; END IF;
  IF NEW.organization_profile_id <> OLD.organization_profile_id OR NEW.auction_id <> OLD.auction_id
    OR NEW.bid_id <> OLD.bid_id OR NEW.quantity <> OLD.quantity OR NEW.reference <> OLD.reference
    OR NEW.participation_round <> OLD.participation_round
    OR (OLD.state <> 'RESERVED' AND NEW.state <> OLD.state) THEN
    RAISE EXCEPTION 'PARTICIPATION_RESERVATION_IMMUTABLE';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_reservation_immutable_trg BEFORE UPDATE OR DELETE ON participation_reservations
  FOR EACH ROW EXECUTE FUNCTION participation_reservation_immutable();

CREATE FUNCTION participation_bid_model_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF EXISTS (SELECT 1 FROM event_auctions WHERE id = NEW.auction_id AND financial_model = 'participation_credits')
    AND NEW.amount_kurus IS NOT NULL THEN RAISE EXCEPTION 'PARTICIPATION_MONEY_BID_FORBIDDEN'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_bid_model_guard_trg BEFORE INSERT OR UPDATE OF amount_kurus, auction_id ON auction_bids
  FOR EACH ROW EXECUTE FUNCTION participation_bid_model_guard();

CREATE FUNCTION direct_ad_package_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.package_code IS NOT NULL AND (
    (NEW.package_code = 'weekly' AND NEW.package_duration_days IS DISTINCT FROM 7)
    OR (NEW.package_code = 'monthly' AND NEW.package_duration_days IS DISTINCT FROM 30)
  ) THEN RAISE EXCEPTION 'AD_PACKAGE_DURATION_INVALID'; END IF;
  IF TG_OP = 'UPDATE' AND OLD.purchase_payment_id IS NOT NULL AND (
    NEW.package_code IS DISTINCT FROM OLD.package_code
    OR NEW.package_duration_days IS DISTINCT FROM OLD.package_duration_days
    OR NEW.purchase_payment_id IS DISTINCT FROM OLD.purchase_payment_id
    OR NEW.price_kurus IS DISTINCT FROM OLD.price_kurus
  ) THEN RAISE EXCEPTION 'AD_PURCHASE_IMMUTABLE'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER direct_ad_package_guard_trg BEFORE INSERT OR UPDATE ON ad_campaigns
  FOR EACH ROW EXECUTE FUNCTION direct_ad_package_guard();