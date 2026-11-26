-- ============================================================
-- PERFORMANCE RPC & INDEXES (Idempotent)
-- Run in Supabase SQL Editor in one shot
-- ============================================================

-- 1. Composite indexes for fast chain/branch queries
CREATE INDEX IF NOT EXISTS idx_claims_chain_resolved_updated ON claims(chain_id, resolved, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_claims_chain_entry ON claims(chain_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_claim_status_log_claim_created ON claim_status_log(claim_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_claim_events_chain_type_created ON claim_events(chain_id, event_type, created_at);
CREATE INDEX IF NOT EXISTS idx_claim_attachments_claim ON claim_attachments(claim_id);

-- 2. Single-roundtrip Dashboard Stats RPC (replaces 10 separate HTTP count queries)
CREATE OR REPLACE FUNCTION get_dashboard_stats(p_chain_id INTEGER, p_branch_id INTEGER DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_today_start TIMESTAMPTZ := date_trunc('day', now());
  v_today_end TIMESTAMPTZ := v_today_start + interval '1 day';
  v_today_date DATE := current_date;
  v_31_days_ago DATE := current_date - interval '31 days';
  v_48_hours_ago TIMESTAMPTZ := now() - interval '48 hours';
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'pending_count', (
      SELECT count(*) FROM claims
      WHERE chain_id = p_chain_id AND resolved = false AND entry_date >= v_31_days_ago
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'not_actioned_count', (
      SELECT count(*) FROM claims
      WHERE chain_id = p_chain_id AND resolved = false AND updated_at < v_48_hours_ago AND entry_date >= v_31_days_ago
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'resolved_today_count', (
      SELECT count(*) FROM claim_events
      WHERE chain_id = p_chain_id AND event_type = 'resolved' AND created_at >= v_today_start AND created_at < v_today_end
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'transactions_today_count', (
      SELECT count(*) FROM transactions
      WHERE chain_id = p_chain_id AND created_at >= v_today_start AND created_at < v_today_end
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'pending_stocks_count', (
      SELECT count(*) FROM pending_stocks
      WHERE chain_id = p_chain_id AND status IN ('pending', 'available')
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'pending_stocks_available_count', (
      SELECT count(*) FROM pending_stocks
      WHERE chain_id = p_chain_id AND status = 'available'
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'cancelled_deliveries_count', (
      SELECT count(*) FROM cancelled_deliveries
      WHERE chain_id = p_chain_id
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'early_refills_count', (
      SELECT count(*) FROM early_refills
      WHERE chain_id = p_chain_id AND status IN ('upcoming', 'due')
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'early_refills_due_count', (
      SELECT count(*) FROM early_refills
      WHERE chain_id = p_chain_id AND status IN ('upcoming', 'due') AND submission_date <= v_today_date
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ),
    'branch_medications_count', (
      SELECT count(*) FROM branch_medications
      WHERE chain_id = p_chain_id AND status = 'pending'
        AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;
