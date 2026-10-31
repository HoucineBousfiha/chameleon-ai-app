-- The credit ledger's write path (PLAN.md Phase 11). Every change to a
-- balance goes through one of these functions. Each one is a single
-- statement for the Neon HTTP driver, so it runs in its own transaction, and
-- each takes a per-account advisory lock first. Two requests for the same
-- account (two devices, a retried job, a webhook arriving at the same
-- moment) therefore run one after the other, never interleaved. Each
-- function writes the ledger entry for what it changed, so that
-- sum(credit_ledger.amount) = sum(credit_grants.remaining) for every account.
-- Times are passed in (p_at) rather than read with now(): the server's clock
-- decides, and tests can fix it.

ALTER TABLE "credit_grants" ADD CONSTRAINT "credit_grants_remaining_check" CHECK ("remaining" >= 0 AND "remaining" <= "amount");
--> statement-breakpoint
ALTER TABLE "credit_charges" ADD CONSTRAINT "credit_charges_cost_check" CHECK ("cost" >= 0);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION billing_lock(p_user text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('billing:' || p_user, 0));
END;
$$;
--> statement-breakpoint
-- Credits that can be spent at p_at: not expired, not revoked.
CREATE OR REPLACE FUNCTION credit_balance(p_user text, p_at timestamptz) RETURNS integer
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(SUM(remaining), 0)::integer
    FROM credit_grants
   WHERE user_id = p_user
     AND revoked_at IS NULL
     AND remaining > 0
     AND (expires_at IS NULL OR expires_at > p_at);
$$;
--> statement-breakpoint
-- Adds credits once per id (a subscription period, a bought pack). Returns
-- false if that id was already granted.
CREATE OR REPLACE FUNCTION credit_grant(
  p_id text, p_user text, p_source text, p_amount integer,
  p_starts timestamptz, p_expires timestamptz, p_period_key text,
  p_product text, p_transaction text, p_at timestamptz
) RETURNS boolean
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM billing_lock(p_user);
  INSERT INTO credit_grants (id, user_id, source, amount, remaining, period_key,
                             product_id, transaction_id, starts_at, expires_at, created_at)
  VALUES (p_id, p_user, p_source, p_amount, p_amount, p_period_key,
          p_product, p_transaction, p_starts, p_expires, p_at)
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  INSERT INTO credit_ledger (user_id, type, amount, balance_after, grant_id, source,
                             period_key, reference, expires_at, created_at)
  VALUES (p_user, 'grant', p_amount, credit_balance(p_user, p_at), p_id, p_source,
          p_period_key, p_transaction, p_expires, p_at);
  RETURN true;
END;
$$;
--> statement-breakpoint
-- Pays for one AI operation before it starts. With p_use_trial, the free
-- analysis is used if the account still has it (or already holds it for
-- this incident). Otherwise credits are reserved: those that expire soonest
-- first, bought packs last. Returns how it was paid ('trial' | 'credits'), or
-- 'insufficient'. The same charge id always gets the same answer, so a
-- repeated request never pays twice.
CREATE OR REPLACE FUNCTION billing_authorize(
  p_charge text, p_user text, p_incident text, p_operation text,
  p_cost integer, p_use_trial boolean, p_at timestamptz
) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  v_charge credit_charges%ROWTYPE;
  v_prev text;
  v_need integer := p_cost;
  v_take integer;
  v_alloc jsonb := '[]'::jsonb;
  g record;
BEGIN
  PERFORM billing_lock(p_user);
  SELECT * INTO v_charge FROM credit_charges WHERE id = p_charge;
  IF FOUND THEN
    IF v_charge.user_id <> p_user THEN
      RAISE EXCEPTION 'billing: charge % belongs to another account', p_charge;
    END IF;
    IF v_charge.status <> 'released' THEN
      RETURN v_charge.funding;
    END IF;
  END IF;

  IF p_use_trial THEN
    INSERT INTO billing_accounts (user_id, created_at, updated_at)
    VALUES (p_user, p_at, p_at) ON CONFLICT (user_id) DO NOTHING;
    SELECT trial_charge_id INTO v_prev FROM billing_accounts
     WHERE user_id = p_user
       AND (trial_status = 'available'
            OR (trial_status = 'reserved' AND trial_incident_id = p_incident));
    IF FOUND THEN
      UPDATE billing_accounts
         SET trial_status = 'reserved', trial_incident_id = p_incident,
             trial_charge_id = p_charge, trial_reserved_at = p_at,
             trial_release_reason = NULL, updated_at = p_at
       WHERE user_id = p_user;
      -- An earlier run of the same incident held it: this run takes over.
      IF v_prev IS NOT NULL AND v_prev <> p_charge THEN
        UPDATE credit_charges
           SET status = 'released', release_reason = 'superseded',
               settled_at = p_at, updated_at = p_at
         WHERE id = v_prev AND status = 'reserved';
        IF FOUND THEN
          INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                                     incident_id, created_at, detail)
          VALUES (p_user, 'trial_release', 0, credit_balance(p_user, p_at), v_prev,
                  p_incident, p_at, jsonb_build_object('reason', 'superseded'));
        END IF;
      END IF;
      INSERT INTO credit_charges (id, user_id, incident_id, operation, funding, cost,
                                  status, allocations, created_at, updated_at)
      VALUES (p_charge, p_user, p_incident, p_operation, 'trial', p_cost,
              'reserved', '[]'::jsonb, p_at, p_at)
      ON CONFLICT (id) DO UPDATE
        SET funding = 'trial', operation = EXCLUDED.operation, cost = EXCLUDED.cost,
            status = 'reserved', allocations = '[]'::jsonb, release_reason = NULL,
            settled_at = NULL, updated_at = EXCLUDED.updated_at;
      INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                                 incident_id, created_at, detail)
      VALUES (p_user, 'trial_reserve', 0, credit_balance(p_user, p_at), p_charge,
              p_incident, p_at, jsonb_build_object('operation', p_operation, 'cost', p_cost));
      RETURN 'trial';
    END IF;
  END IF;

  IF p_cost <= 0 OR credit_balance(p_user, p_at) < p_cost THEN
    RETURN 'insufficient';
  END IF;
  FOR g IN
    SELECT id, remaining FROM credit_grants
     WHERE user_id = p_user AND revoked_at IS NULL AND remaining > 0
       AND (expires_at IS NULL OR expires_at > p_at)
     ORDER BY expires_at ASC NULLS LAST, created_at ASC, id ASC
  LOOP
    EXIT WHEN v_need = 0;
    v_take := LEAST(g.remaining, v_need);
    UPDATE credit_grants SET remaining = remaining - v_take WHERE id = g.id;
    v_alloc := v_alloc || jsonb_build_array(jsonb_build_object('grantId', g.id, 'amount', v_take));
    v_need := v_need - v_take;
  END LOOP;
  INSERT INTO credit_charges (id, user_id, incident_id, operation, funding, cost,
                              status, allocations, created_at, updated_at)
  VALUES (p_charge, p_user, p_incident, p_operation, 'credits', p_cost,
          'reserved', v_alloc, p_at, p_at)
  ON CONFLICT (id) DO UPDATE
    SET funding = 'credits', operation = EXCLUDED.operation, cost = EXCLUDED.cost,
        status = 'reserved', allocations = EXCLUDED.allocations, release_reason = NULL,
        settled_at = NULL, updated_at = EXCLUDED.updated_at;
  INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                             incident_id, created_at, detail)
  VALUES (p_user, 'reserve', -p_cost, credit_balance(p_user, p_at), p_charge,
          p_incident, p_at, jsonb_build_object('operation', p_operation, 'allocations', v_alloc));
  RETURN 'credits';
END;
$$;
--> statement-breakpoint
-- The operation succeeded: its payment becomes final. A trial-funded run
-- that produced its report uses up the free analysis, whatever happened
-- to its reservation meanwhile. Returns false if there was nothing to do.
CREATE OR REPLACE FUNCTION credit_capture(p_charge text, p_at timestamptz) RETURNS boolean
LANGUAGE plpgsql AS $$
DECLARE
  v credit_charges%ROWTYPE;
BEGIN
  SELECT * INTO v FROM credit_charges WHERE id = p_charge;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  PERFORM billing_lock(v.user_id);
  SELECT * INTO v FROM credit_charges WHERE id = p_charge;
  IF v.status = 'captured' OR (v.funding = 'credits' AND v.status <> 'reserved') THEN
    RETURN false;
  END IF;
  UPDATE credit_charges
     SET status = 'captured', release_reason = NULL, settled_at = p_at, updated_at = p_at
   WHERE id = p_charge;
  IF v.funding = 'trial' THEN
    INSERT INTO billing_accounts (user_id, created_at, updated_at)
    VALUES (v.user_id, p_at, p_at) ON CONFLICT (user_id) DO NOTHING;
    UPDATE billing_accounts
       SET trial_status = 'consumed', trial_consumed_at = COALESCE(trial_consumed_at, p_at),
           trial_incident_id = v.incident_id, trial_charge_id = p_charge, updated_at = p_at
     WHERE user_id = v.user_id;
    INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                               incident_id, created_at)
    VALUES (v.user_id, 'trial_consume', 0, credit_balance(v.user_id, p_at), p_charge,
            v.incident_id, p_at);
  ELSE
    INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                               incident_id, created_at, detail)
    VALUES (v.user_id, 'capture', 0, credit_balance(v.user_id, p_at), p_charge,
            v.incident_id, p_at, jsonb_build_object('cost', v.cost));
  END IF;
  RETURN true;
END;
$$;
--> statement-breakpoint
-- The operation failed or never ran: the credits go back to the grants
-- that paid (unless a grant was revoked meanwhile, e.g. a refunded pack),
-- or the free analysis becomes available again. Only a reserved charge
-- can be released, so a retried release does nothing.
CREATE OR REPLACE FUNCTION credit_release(p_charge text, p_reason text, p_at timestamptz) RETURNS boolean
LANGUAGE plpgsql AS $$
DECLARE
  v credit_charges%ROWTYPE;
  a record;
  v_restored integer := 0;
BEGIN
  SELECT * INTO v FROM credit_charges WHERE id = p_charge;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  PERFORM billing_lock(v.user_id);
  SELECT * INTO v FROM credit_charges WHERE id = p_charge;
  IF v.status <> 'reserved' THEN
    RETURN false;
  END IF;
  UPDATE credit_charges
     SET status = 'released', release_reason = p_reason, settled_at = p_at, updated_at = p_at
   WHERE id = p_charge;
  IF v.funding = 'trial' THEN
    UPDATE billing_accounts
       SET trial_status = 'available', trial_charge_id = NULL, trial_incident_id = NULL,
           trial_released_at = p_at, trial_release_reason = p_reason, updated_at = p_at
     WHERE user_id = v.user_id AND trial_status = 'reserved' AND trial_charge_id = p_charge;
    INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                               incident_id, created_at, detail)
    VALUES (v.user_id, 'trial_release', 0, credit_balance(v.user_id, p_at), p_charge,
            v.incident_id, p_at, jsonb_build_object('reason', p_reason));
    RETURN true;
  END IF;
  FOR a IN SELECT * FROM jsonb_to_recordset(v.allocations) AS x("grantId" text, amount integer)
  LOOP
    UPDATE credit_grants SET remaining = remaining + a.amount
     WHERE id = a."grantId" AND revoked_at IS NULL AND remaining + a.amount <= amount;
    IF FOUND THEN
      v_restored := v_restored + a.amount;
    END IF;
  END LOOP;
  INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                             incident_id, created_at, detail)
  VALUES (v.user_id, 'release', v_restored, credit_balance(v.user_id, p_at), p_charge,
          v.incident_id, p_at, jsonb_build_object('reason', p_reason, 'cost', v.cost));
  RETURN true;
END;
$$;
--> statement-breakpoint
-- Removes what's left of a grant (a refunded pack or subscription period).
-- Credits already spent are not taken back. Returns the credits removed,
-- or -1 if the grant was already revoked or doesn't exist.
CREATE OR REPLACE FUNCTION credit_revoke(p_grant text, p_reason text, p_at timestamptz) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  v credit_grants%ROWTYPE;
BEGIN
  SELECT * INTO v FROM credit_grants WHERE id = p_grant;
  IF NOT FOUND THEN
    RETURN -1;
  END IF;
  PERFORM billing_lock(v.user_id);
  SELECT * INTO v FROM credit_grants WHERE id = p_grant;
  IF v.revoked_at IS NOT NULL THEN
    RETURN -1;
  END IF;
  UPDATE credit_grants
     SET remaining = 0, revoked_at = p_at, revoke_reason = p_reason
   WHERE id = p_grant;
  INSERT INTO credit_ledger (user_id, type, amount, balance_after, grant_id, source,
                             reference, created_at, detail)
  VALUES (v.user_id, 'revoke', -v.remaining, credit_balance(v.user_id, p_at), p_grant,
          v.source, v.transaction_id, p_at,
          jsonb_build_object('reason', p_reason, 'removed', v.remaining,
                             'alreadyUsed', v.amount - v.remaining));
  RETURN v.remaining;
END;
$$;
--> statement-breakpoint
-- Writes off what's left of the account's expired grants, so the ledger
-- keeps matching the grants. Returns the credits written off.
CREATE OR REPLACE FUNCTION credit_expire(p_user text, p_at timestamptz) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  g record;
  v_total integer := 0;
BEGIN
  PERFORM billing_lock(p_user);
  FOR g IN
    SELECT id, remaining, source, period_key, expires_at FROM credit_grants
     WHERE user_id = p_user AND revoked_at IS NULL AND remaining > 0
       AND expires_at IS NOT NULL AND expires_at <= p_at
     ORDER BY expires_at
  LOOP
    UPDATE credit_grants SET remaining = 0 WHERE id = g.id;
    v_total := v_total + g.remaining;
    INSERT INTO credit_ledger (user_id, type, amount, balance_after, grant_id, source,
                               period_key, expires_at, created_at)
    VALUES (p_user, 'expire', -g.remaining, credit_balance(p_user, p_at), g.id, g.source,
            g.period_key, g.expires_at, p_at);
  END LOOP;
  RETURN v_total;
END;
$$;
