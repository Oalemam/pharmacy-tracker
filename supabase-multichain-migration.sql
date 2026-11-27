-- ============================================================
-- MULTI-CHAIN & MULTI-BRANCH MIGRATION (Idempotent)
-- Run in Supabase SQL Editor in one shot
-- ============================================================

-- 1. Chains table
CREATE TABLE IF NOT EXISTS chains (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  admin_password_hash TEXT NOT NULL,
  user_password_hash TEXT NOT NULL,
  urn_label TEXT NOT NULL DEFAULT 'URN',
  urn_length INTEGER DEFAULT 7,
  hidden_tabs JSONB DEFAULT '[]'::jsonb,
  tab_config JSONB DEFAULT '[]'::jsonb,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chains_code ON chains(code);
ALTER TABLE chains ADD COLUMN IF NOT EXISTS urn_label TEXT NOT NULL DEFAULT 'URN';
ALTER TABLE chains ADD COLUMN IF NOT EXISTS urn_length INTEGER DEFAULT 7;
ALTER TABLE chains ADD COLUMN IF NOT EXISTS hidden_tabs JSONB DEFAULT '[]'::jsonb;
ALTER TABLE chains ADD COLUMN IF NOT EXISTS tab_config JSONB DEFAULT '[]'::jsonb;

-- 2. Branches table
CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  chain_id INTEGER NOT NULL REFERENCES chains(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(chain_id, name)
);
CREATE INDEX IF NOT EXISTS idx_branches_chain_id ON branches(chain_id);

-- 3. Update staff_users for chain_id + branch_ids
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS branch_ids JSONB DEFAULT '[]'::jsonb;
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_users_chain_name ON staff_users(chain_id, name);

-- 4. Add chain_id and branch_id to all operational tables
ALTER TABLE claims ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE claim_events ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE claim_events ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE claim_status_log ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE claim_status_log ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS is_closed BOOLEAN DEFAULT false;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS closed_by TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS closed_note TEXT;

ALTER TABLE pending_stocks ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE pending_stocks ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE pending_stocks_archive ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE pending_stocks_archive ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE cancelled_deliveries ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE cancelled_deliveries ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE claimed_deliveries ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE early_refills ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE early_refills ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE early_refills_archive ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE early_refills_archive ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE branch_medications ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE branch_medications ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE branch_medications_archive ADD COLUMN IF NOT EXISTS chain_id INTEGER REFERENCES chains(id) ON DELETE CASCADE;
ALTER TABLE branch_medications_archive ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

-- 5. Seed default chain MCME and default branch Dubai Mall, and backfill existing rows
INSERT INTO chains (code, name, admin_password_hash, user_password_hash)
VALUES (
  'MCME',
  'MCME',
  '$2b$10$juHXDZ5XdI.MOlHLbKlH6uszQHyP4x4mvPPpHJQXLzeKr9YXaqSYm',
  '$2b$10$78fXtwjuhPOAAwFOv.Qj4eXqOaoo0HLg9rZiXPUpKrJnorSmvVYRG'
)
ON CONFLICT (code) DO NOTHING;

DO $$
DECLARE
  v_chain_id INTEGER;
  v_branch_id INTEGER;
BEGIN
  SELECT id INTO v_chain_id FROM chains WHERE code = 'MCME';

  INSERT INTO branches (chain_id, name)
  VALUES (v_chain_id, 'Dubai Mall')
  ON CONFLICT (chain_id, name) DO NOTHING;

  SELECT id INTO v_branch_id FROM branches WHERE chain_id = v_chain_id AND name = 'Dubai Mall';

  UPDATE staff_users SET chain_id = v_chain_id WHERE chain_id IS NULL;
  UPDATE claims SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE claim_events SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE claim_status_log SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE transactions SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE pending_stocks SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE pending_stocks_archive SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE cancelled_deliveries SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE claimed_deliveries SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE early_refills SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE early_refills_archive SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE branch_medications SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
  UPDATE branch_medications_archive SET chain_id = v_chain_id, branch_id = COALESCE(branch_id, v_branch_id) WHERE chain_id IS NULL;
END $$;

-- 6. Indexes for chain/branch filtering
CREATE INDEX IF NOT EXISTS idx_claims_chain_branch ON claims(chain_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_tx_chain_branch ON transactions(chain_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_stocks_chain_branch ON pending_stocks(chain_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_cancelled_chain_branch ON cancelled_deliveries(chain_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_refills_chain_branch ON early_refills(chain_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_branch_meds_chain_branch ON branch_medications(chain_id, branch_id);
