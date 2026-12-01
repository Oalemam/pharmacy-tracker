-- ============================================================
-- CANCELLED DELIVERIES BATCH QR & EXCEL MIGRATION (Idempotent)
-- Run in Supabase SQL Editor before deploying backend/frontend
-- ============================================================

-- 1. Extend cancelled_deliveries
ALTER TABLE cancelled_deliveries ADD COLUMN IF NOT EXISTS order_number TEXT DEFAULT '';
ALTER TABLE cancelled_deliveries ADD COLUMN IF NOT EXISTS total_amount NUMERIC(12, 2);
ALTER TABLE cancelled_deliveries ADD COLUMN IF NOT EXISTS cancellation_reason TEXT DEFAULT '';

-- Backfill legacy notes into cancellation_reason where empty
UPDATE cancelled_deliveries
SET cancellation_reason = notes
WHERE COALESCE(cancellation_reason, '') = '' AND COALESCE(notes, '') <> '';

-- 2. Extend claimed_deliveries (archive)
ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS order_number TEXT DEFAULT '';
ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS total_amount NUMERIC(12, 2);
ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS cancellation_reason TEXT DEFAULT '';
ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT '';
ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS claim_comment TEXT DEFAULT '';

-- 3. Indexes for fast duplicate checking, search, and analytics
CREATE INDEX IF NOT EXISTS idx_cancelled_chain_order ON cancelled_deliveries(chain_id, order_number);
CREATE INDEX IF NOT EXISTS idx_claimed_chain_order ON claimed_deliveries(chain_id, order_number);
CREATE INDEX IF NOT EXISTS idx_cancelled_chain_branch_created ON cancelled_deliveries(chain_id, branch_id, created_at DESC);
