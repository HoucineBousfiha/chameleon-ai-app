-- One free analysis per email address (on top of one per account). The
-- caller passes the keyed fingerprints of every verified address of the
-- account (src/server/billing/email-identity.ts). The free analysis is
-- refused if any of them was used by another account (even a deleted one)
-- or is held by another account's run right now. Each fingerprint is locked
-- (in sorted order, after the account lock) so that two accounts sharing an
-- address can't both take it at the same moment.

DROP FUNCTION IF EXISTS billing_authorize(text, text, text, text, integer, boolean, timestamptz);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION billing_authorize(
  p_charge text, p_user text, p_incident text, p_operation text,
  p_cost integer, p_use_trial boolean, p_fingerprints jsonb, p_at timestamptz
) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  v_charge credit_charges%ROWTYPE;
  v_prev text;
  v_fps text[];
  v_fp text;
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

  SELECT COALESCE(array_agg(DISTINCT x ORDER BY x), '{}')
    INTO v_fps
    FROM jsonb_array_elements_text(COALESCE(p_fingerprints, '[]'::jsonb)) AS x;

  -- Without a verified, usable address there is no free analysis.
  IF p_use_trial AND array_length(v_fps, 1) > 0 THEN
    FOREACH v_fp IN ARRAY v_fps LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended('trial:' || v_fp, 0));
    END LOOP;
    IF NOT EXISTS (
      SELECT 1 FROM trial_redemptions
       WHERE fingerprint = ANY (v_fps)
         AND (user_id IS DISTINCT FROM p_user OR status = 'consumed')
    ) THEN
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
        -- This run holds these addresses' free analysis.
        INSERT INTO trial_redemptions (fingerprint, user_id, status, charge_id, incident_id, created_at)
        SELECT f, p_user, 'reserved', p_charge, p_incident, p_at FROM unnest(v_fps) AS f
        ON CONFLICT (fingerprint) DO UPDATE
          SET charge_id = EXCLUDED.charge_id, incident_id = EXCLUDED.incident_id
          WHERE trial_redemptions.user_id = p_user AND trial_redemptions.status = 'reserved';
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
                                    status, allocations, fingerprints, created_at, updated_at)
        VALUES (p_charge, p_user, p_incident, p_operation, 'trial', p_cost,
                'reserved', '[]'::jsonb, to_jsonb(v_fps), p_at, p_at)
        ON CONFLICT (id) DO UPDATE
          SET funding = 'trial', operation = EXCLUDED.operation, cost = EXCLUDED.cost,
              status = 'reserved', allocations = '[]'::jsonb, fingerprints = EXCLUDED.fingerprints,
              release_reason = NULL, settled_at = NULL, updated_at = EXCLUDED.updated_at;
        INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                                   incident_id, created_at, detail)
        VALUES (p_user, 'trial_reserve', 0, credit_balance(p_user, p_at), p_charge,
                p_incident, p_at, jsonb_build_object('operation', p_operation, 'cost', p_cost));
        RETURN 'trial';
      END IF;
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
                              status, allocations, fingerprints, created_at, updated_at)
  VALUES (p_charge, p_user, p_incident, p_operation, 'credits', p_cost,
          'reserved', v_alloc, '[]'::jsonb, p_at, p_at)
  ON CONFLICT (id) DO UPDATE
    SET funding = 'credits', operation = EXCLUDED.operation, cost = EXCLUDED.cost,
        status = 'reserved', allocations = EXCLUDED.allocations, fingerprints = '[]'::jsonb,
        release_reason = NULL, settled_at = NULL, updated_at = EXCLUDED.updated_at;
  INSERT INTO credit_ledger (user_id, type, amount, balance_after, charge_id,
                             incident_id, created_at, detail)
  VALUES (p_user, 'reserve', -p_cost, credit_balance(p_user, p_at), p_charge,
          p_incident, p_at, jsonb_build_object('operation', p_operation, 'allocations', v_alloc));
  RETURN 'credits';
END;
$$;
--> statement-breakpoint
-- As before, and a trial-funded run that delivered its report marks the
-- addresses it was taken with as used, for good (even if a restart of the
-- same incident took the hold over meanwhile).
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
    INSERT INTO trial_redemptions (fingerprint, user_id, status, charge_id, incident_id,
                                   created_at, consumed_at)
    SELECT f, v.user_id, 'consumed', p_charge, v.incident_id, p_at, p_at
      FROM jsonb_array_elements_text(v.fingerprints) AS f
    ON CONFLICT (fingerprint) DO UPDATE
      SET status = 'consumed', charge_id = EXCLUDED.charge_id,
          consumed_at = COALESCE(trial_redemptions.consumed_at, EXCLUDED.consumed_at)
      WHERE trial_redemptions.user_id = v.user_id;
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
-- As before, and a failed trial run frees its addresses' hold.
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
    DELETE FROM trial_redemptions
     WHERE charge_id = p_charge AND user_id = v.user_id AND status = 'reserved';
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
