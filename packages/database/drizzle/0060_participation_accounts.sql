-- Do not reinterpret historical money as rights. Abort before any schema changes
-- if a legacy financial auction is still live (including draft/payment default).
LOCK TABLE event_auctions IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM event_auctions WHERE mode = 'sealed_hosting_bid'
    AND status IN ('draft','open','closed','winner_selected','payment_pending','payment_defaulted')) THEN
    RAISE EXCEPTION 'ACTIVE_LEGACY_AUCTION_TRANSITION_BLOCKED';
  END IF;
END $$;

ALTER TABLE event_auctions ADD COLUMN financial_model varchar(30) NOT NULL DEFAULT 'legacy_money';
ALTER TABLE event_auctions ADD COLUMN required_participation_credits integer;
ALTER TABLE event_auctions ADD COLUMN participation_locked_at timestamptz;
ALTER TABLE event_auctions ADD COLUMN participation_round integer NOT NULL DEFAULT 1;
ALTER TABLE event_auctions ADD CONSTRAINT event_auctions_credit_model_chk CHECK (
  (financial_model = 'legacy_money' AND required_participation_credits IS NULL)
  OR (financial_model = 'participation_credits' AND mode = 'sealed_hosting_bid'
    AND required_participation_credits > 0 AND required_participation_credits IS NOT NULL)
);

CREATE TABLE participation_accounts (
  organization_profile_id uuid PRIMARY KEY REFERENCES organization_profiles(id) ON DELETE RESTRICT,
  available_credits integer NOT NULL DEFAULT 0 CHECK (available_credits >= 0),
  reserved_credits integer NOT NULL DEFAULT 0 CHECK (reserved_credits >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE participation_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_profile_id uuid NOT NULL REFERENCES participation_accounts(organization_profile_id) ON DELETE RESTRICT,
  auction_id uuid NOT NULL REFERENCES event_auctions(id) ON DELETE RESTRICT,
  bid_id uuid NOT NULL REFERENCES auction_bids(id) ON DELETE RESTRICT,
  participation_round integer NOT NULL CHECK (participation_round > 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  state varchar(20) NOT NULL DEFAULT 'RESERVED' CHECK (state IN ('RESERVED','RELEASED','CONSUMED')),
  reference uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (bid_id, participation_round)
);
CREATE UNIQUE INDEX participation_one_open_reservation ON participation_reservations(auction_id, organization_profile_id)
  WHERE state = 'RESERVED';
CREATE TABLE participation_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_profile_id uuid NOT NULL REFERENCES participation_accounts(organization_profile_id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  type varchar(20) NOT NULL CHECK (type IN ('PURCHASE','RESERVE','RELEASE','CONSUME')),
  reason text NOT NULL,
  auction_id uuid REFERENCES event_auctions(id) ON DELETE RESTRICT,
  payment_id uuid REFERENCES payment_intents(id) ON DELETE RESTRICT,
  reservation_id uuid REFERENCES participation_reservations(id) ON DELETE RESTRICT,
  reference text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((type = 'PURCHASE' AND payment_id IS NOT NULL AND reservation_id IS NULL)
    OR (type <> 'PURCHASE' AND reservation_id IS NOT NULL AND auction_id IS NOT NULL)),
  UNIQUE (payment_id, type),
  UNIQUE (reservation_id, type)
);
CREATE INDEX participation_history ON participation_movements(organization_profile_id, created_at DESC);

CREATE FUNCTION participation_business_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM organization_profiles p JOIN organizations o ON o.id = p.organization_id
    WHERE p.id = NEW.organization_profile_id AND o.type = 'business') THEN
    RAISE EXCEPTION 'PARTICIPATION_BUSINESS_REQUIRED' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_business_only_trg BEFORE INSERT OR UPDATE OF organization_profile_id ON participation_accounts
  FOR EACH ROW EXECUTE FUNCTION participation_business_only();

CREATE FUNCTION participation_history_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  RAISE EXCEPTION 'PARTICIPATION_HISTORY_IMMUTABLE' USING ERRCODE = '23514';
END $$;
CREATE TRIGGER participation_history_immutable_trg BEFORE UPDATE OR DELETE ON participation_movements
  FOR EACH ROW EXECUTE FUNCTION participation_history_immutable();

-- The reservation row and both balance projections always change in the caller's
-- transaction. Lock ordering: auction, account, reservation.
CREATE FUNCTION participation_resolve(reservation uuid, action text, reason_text text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r participation_reservations%ROWTYPE;
BEGIN
  IF action NOT IN ('RELEASE','CONSUME') THEN RAISE EXCEPTION 'PARTICIPATION_ACTION_INVALID'; END IF;
  SELECT * INTO r FROM participation_reservations WHERE id = reservation;
  IF NOT FOUND THEN RAISE EXCEPTION 'PARTICIPATION_RESERVATION_NOT_FOUND'; END IF;
  PERFORM 1 FROM event_auctions WHERE id = r.auction_id FOR UPDATE;
  PERFORM 1 FROM participation_accounts WHERE organization_profile_id = r.organization_profile_id FOR UPDATE;
  SELECT * INTO r FROM participation_reservations WHERE id = reservation FOR UPDATE;
  IF r.state <> 'RESERVED' THEN RETURN; END IF;
  UPDATE participation_accounts SET reserved_credits = reserved_credits - r.quantity,
    available_credits = available_credits + CASE WHEN action = 'RELEASE' THEN r.quantity ELSE 0 END,
    updated_at = now() WHERE organization_profile_id = r.organization_profile_id;
  UPDATE participation_reservations SET state = CASE WHEN action = 'RELEASE' THEN 'RELEASED' ELSE 'CONSUMED' END,
    resolved_at = now() WHERE id = r.id;
  INSERT INTO participation_movements(organization_profile_id, quantity, type, reason, auction_id, reservation_id, reference)
    VALUES (r.organization_profile_id, r.quantity, action, reason_text, r.auction_id, r.id, action || ':' || r.id);
END $$;

CREATE FUNCTION participation_auction_model_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF TG_OP = 'INSERT' AND NEW.mode = 'sealed_hosting_bid' THEN
    NEW.financial_model := 'participation_credits';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.financial_model <> OLD.financial_model THEN RAISE EXCEPTION 'AUCTION_FINANCIAL_MODEL_IMMUTABLE'; END IF;
    IF OLD.participation_locked_at IS NOT NULL AND
      NEW.required_participation_credits IS DISTINCT FROM OLD.required_participation_credits THEN
      RAISE EXCEPTION 'AUCTION_REQUIRED_CREDITS_LOCKED' USING ERRCODE = '23514';
    END IF;
    IF OLD.participation_locked_at IS NOT NULL THEN NEW.participation_locked_at := OLD.participation_locked_at; END IF;
  END IF;
  IF NEW.financial_model = 'participation_credits' AND NEW.status IN ('payment_pending','winner_selected','payment_defaulted') THEN
    RAISE EXCEPTION 'PARTICIPATION_AUCTION_PAYMENT_FORBIDDEN';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_auction_model_guard_trg BEFORE INSERT OR UPDATE ON event_auctions
  FOR EACH ROW EXECUTE FUNCTION participation_auction_model_guard();

CREATE FUNCTION participation_bid_accounting() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a event_auctions%ROWTYPE; r participation_reservations%ROWTYPE;
BEGIN
  SELECT * INTO a FROM event_auctions WHERE id = NEW.auction_id FOR UPDATE;
  IF a.financial_model <> 'participation_credits' THEN RETURN NEW; END IF;
  IF NEW.amount_kurus IS NOT NULL THEN RAISE EXCEPTION 'PARTICIPATION_MONEY_BID_FORBIDDEN'; END IF;
  IF NEW.status = 'submitted' AND (TG_OP = 'INSERT' OR OLD.status <> 'submitted') THEN
    IF a.status <> 'open' OR now() < a.opens_at OR now() >= a.closes_at THEN
      RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_OPEN';
    END IF;
    INSERT INTO participation_accounts(organization_profile_id) VALUES (NEW.organization_profile_id) ON CONFLICT DO NOTHING;
    UPDATE participation_accounts SET available_credits = available_credits - a.required_participation_credits,
      reserved_credits = reserved_credits + a.required_participation_credits, updated_at = now()
      WHERE organization_profile_id = NEW.organization_profile_id AND available_credits >= a.required_participation_credits;
    IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_PARTICIPATION_CREDITS' USING ERRCODE = '23514'; END IF;
    INSERT INTO participation_reservations(organization_profile_id, auction_id, bid_id, participation_round, quantity, reference)
      VALUES (NEW.organization_profile_id, a.id, NEW.id, a.participation_round, a.required_participation_credits, gen_random_uuid()) RETURNING * INTO r;
    INSERT INTO participation_movements(organization_profile_id, quantity, type, reason, auction_id, reservation_id, reference)
      VALUES (r.organization_profile_id, r.quantity, 'RESERVE', 'auction_participation', a.id, r.id, 'RESERVE:' || r.id);
    UPDATE event_auctions SET participation_locked_at = coalesce(participation_locked_at, now()) WHERE id = a.id;
  ELSIF NEW.status IN ('selected','not_selected','withdrawn','disqualified') THEN
    FOR r IN SELECT * FROM participation_reservations WHERE bid_id = NEW.id AND state = 'RESERVED' LOOP
      PERFORM participation_resolve(r.id, CASE WHEN NEW.status = 'selected' THEN 'CONSUME' ELSE 'RELEASE' END, 'bid_' || NEW.status);
    END LOOP;
    IF NEW.status = 'selected' AND NOT EXISTS (SELECT 1 FROM participation_reservations
      WHERE bid_id = NEW.id AND participation_round = a.participation_round AND state = 'CONSUMED') THEN
      RAISE EXCEPTION 'PARTICIPATION_RESERVATION_REQUIRED';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_bid_accounting_trg AFTER INSERT OR UPDATE OF status ON auction_bids
  FOR EACH ROW EXECUTE FUNCTION participation_bid_accounting();

CREATE FUNCTION participation_cancel_release() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  IF NEW.financial_model = 'participation_credits' AND NEW.status IN ('cancelled','failed') THEN
    FOR r IN SELECT id FROM participation_reservations WHERE auction_id = NEW.id AND state = 'RESERVED' ORDER BY organization_profile_id LOOP
      PERFORM participation_resolve(r.id, 'RELEASE', 'auction_cancelled');
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_cancel_release_trg AFTER UPDATE OF status ON event_auctions
  FOR EACH ROW EXECUTE FUNCTION participation_cancel_release();

CREATE FUNCTION participation_assignment_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF EXISTS (SELECT 1 FROM event_auctions WHERE id = NEW.hosting_round_id AND financial_model = 'participation_credits') THEN
    IF NEW.financial_bid_amount_kurus IS NOT NULL OR NEW.payment_state <> 'not_required'
      OR NEW.auction_payment_obligation_id IS NOT NULL OR NEW.payment_ledger_transaction_id IS NOT NULL
      OR NEW.refund_ledger_transaction_id IS NOT NULL THEN RAISE EXCEPTION 'PARTICIPATION_ASSIGNMENT_FINANCE_FORBIDDEN'; END IF;
    IF NEW.status = 'active' AND NOT EXISTS (SELECT 1 FROM participation_reservations r JOIN event_auctions a ON a.id = r.auction_id
      WHERE r.auction_id = NEW.hosting_round_id AND r.bid_id = NEW.source_offer_id AND r.organization_profile_id = NEW.organization_profile_id
        AND r.state = 'CONSUMED' AND r.participation_round = a.participation_round) THEN
      RAISE EXCEPTION 'PARTICIPATION_CONSUMED_RESERVATION_REQUIRED';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_assignment_guard_trg BEFORE INSERT OR UPDATE ON event_host_assignments
  FOR EACH ROW EXECUTE FUNCTION participation_assignment_guard();

CREATE FUNCTION participation_assignment_cancelled() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF OLD.status = 'active' AND NEW.status = 'cancelled' THEN
    UPDATE event_auctions SET status = 'closed', selected_bid_id = NULL, awarded_at = NULL,
      participation_round = participation_round + 1, updated_at = now()
      WHERE id = NEW.hosting_round_id AND financial_model = 'participation_credits' AND status = 'awarded';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_assignment_cancelled_trg AFTER UPDATE OF status ON event_host_assignments
  FOR EACH ROW EXECUTE FUNCTION participation_assignment_cancelled();

CREATE FUNCTION participation_no_money_obligation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF EXISTS (SELECT 1 FROM event_auctions WHERE id = NEW.auction_id AND financial_model = 'participation_credits') THEN
    RAISE EXCEPTION 'PARTICIPATION_AUCTION_PAYMENT_FORBIDDEN';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_no_money_obligation_trg BEFORE INSERT OR UPDATE ON auction_payment_obligations
  FOR EACH ROW EXECUTE FUNCTION participation_no_money_obligation();

-- Keep old purpose values without rewriting any historical financial row.
ALTER TABLE payment_intents ALTER COLUMN purpose TYPE varchar(40) USING purpose::text;
ALTER TABLE payment_intents ADD COLUMN product_snapshot jsonb;
ALTER TABLE payment_intents ADD COLUMN provider_payment_id varchar(180);
CREATE UNIQUE INDEX payment_intents_provider_payment_uidx ON payment_intents(provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE TABLE ad_packages (
  code varchar(20) PRIMARY KEY CHECK (code IN ('weekly','monthly')),
  duration_days integer NOT NULL,
  price_kurus bigint CHECK (price_kurus > 0),
  updated_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((code = 'weekly' AND duration_days = 7) OR (code = 'monthly' AND duration_days = 30))
);
-- Prices are deliberately unconfigured: only SuperAdmin may set them.
INSERT INTO ad_packages(code, duration_days) VALUES ('weekly', 7), ('monthly', 30);
ALTER TABLE ad_campaigns ADD COLUMN package_code varchar(20) REFERENCES ad_packages(code) ON DELETE RESTRICT;
ALTER TABLE ad_campaigns ADD COLUMN package_duration_days integer;
ALTER TABLE ad_campaigns ADD COLUMN purchase_payment_id uuid REFERENCES payment_intents(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX ad_campaigns_purchase_payment_uidx ON ad_campaigns(purchase_payment_id) WHERE purchase_payment_id IS NOT NULL;

CREATE FUNCTION purchased_ad_not_cancellable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.status = 'cancelled' AND (OLD.purchase_payment_id IS NOT NULL OR EXISTS (
    SELECT 1 FROM payment_intents WHERE purpose = 'ad_purchase' AND product_snapshot->>'campaignId' = OLD.id::text
      AND status IN ('created','pending','succeeded'))) THEN RAISE EXCEPTION 'AD_PURCHASE_NOT_CANCELLABLE'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER purchased_ad_not_cancellable_trg BEFORE UPDATE OF status ON ad_campaigns
  FOR EACH ROW EXECUTE FUNCTION purchased_ad_not_cancellable();

-- Historical accounts/entries remain inspectable, but cannot receive or spend money.
UPDATE ledger_accounts SET status = 'closed' WHERE account_type IN ('user_wallet_liability','business_wallet_liability');
CREATE FUNCTION retired_tl_account_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.account_type IN ('user_wallet_liability','business_wallet_liability') AND NEW.status <> 'closed' THEN
    RAISE EXCEPTION 'TL_WALLET_RETIRED';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER retired_tl_account_guard_trg BEFORE INSERT OR UPDATE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION retired_tl_account_guard();

CREATE FUNCTION participation_credit_purchase() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.type = 'PURCHASE' THEN
    IF NOT EXISTS (SELECT 1 FROM payment_intents p WHERE p.id = NEW.payment_id
      AND p.purpose = 'participation_purchase' AND p.status = 'succeeded'
      AND p.organization_profile_id = NEW.organization_profile_id
      AND (p.product_snapshot->>'quantity')::integer = NEW.quantity
      AND p.amount_kurus = NEW.quantity::bigint * 10000) THEN
      RAISE EXCEPTION 'PARTICIPATION_VERIFIED_PAYMENT_REQUIRED';
    END IF;
    UPDATE participation_accounts SET available_credits = available_credits + NEW.quantity, updated_at = now()
      WHERE organization_profile_id = NEW.organization_profile_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participation_credit_purchase_trg AFTER INSERT ON participation_movements
  FOR EACH ROW EXECUTE FUNCTION participation_credit_purchase();
CREATE OR REPLACE FUNCTION "event_hosting_validate_offer_terms_write"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  round_mode "event_hosting_mode";
  round_status "auction_status";
  credit_model boolean;
  round_opens_at timestamptz;
  round_closes_at timestamptz;
BEGIN
  SELECT "mode", "status", "opens_at", "closes_at"
  INTO round_mode, round_status, round_opens_at, round_closes_at
  FROM "event_auctions"
  WHERE "id" = NEW."auction_id"
  FOR SHARE;

  IF round_mode IS NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_FOUND' USING ERRCODE = '23503';
  END IF;

  IF round_status <> 'open' OR now() < round_opens_at OR now() >= round_closes_at THEN
    RAISE EXCEPTION 'EVENT_HOSTING_ROUND_NOT_OPEN' USING ERRCODE = '23514';
  END IF;

  SELECT financial_model = 'participation_credits' INTO credit_model FROM event_auctions WHERE id = NEW.auction_id;
  IF TG_OP = 'UPDATE' AND OLD."status" <> 'submitted' AND NOT (credit_model AND NEW.status = 'submitted') THEN
    RAISE EXCEPTION 'EVENT_HOSTING_OFFER_NOT_EDITABLE' USING ERRCODE = '23514';
  END IF;

  IF round_mode = 'hosting_offers' AND NEW."amount_kurus" IS NOT NULL THEN
    RAISE EXCEPTION 'EVENT_HOSTING_FINANCIAL_AMOUNT_FORBIDDEN' USING ERRCODE = '23514';
  END IF;

  IF round_mode = 'sealed_hosting_bid' THEN
    IF NOT credit_model AND (NEW."amount_kurus" IS NULL OR NEW."amount_kurus" <= 0) THEN
      RAISE EXCEPTION 'EVENT_HOSTING_SEALED_BID_AMOUNT_REQUIRED' USING ERRCODE = '23514';
    END IF;
    IF NEW."participant_benefit" IS NULL OR char_length(btrim(NEW."participant_benefit")) = 0 THEN
      RAISE EXCEPTION 'EVENT_HOSTING_PARTICIPANT_BENEFIT_REQUIRED' USING ERRCODE = '23514';
    END IF;
    IF jsonb_typeof(NEW."offer_terms_json"->'facilityCommitments') <> 'array'
      OR jsonb_array_length(NEW."offer_terms_json"->'facilityCommitments') = 0
    THEN
      RAISE EXCEPTION 'EVENT_HOSTING_FACILITY_COMMITMENTS_REQUIRED' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
