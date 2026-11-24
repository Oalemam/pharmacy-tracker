-- ============================================================
-- Pharmacy Tracker - Supabase Schema
-- Run this in the Supabase SQL Editor to initialize the database
-- ============================================================

-- ==================== TABLES ====================

-- Claims table (Pending + Resolved entries)
CREATE TABLE IF NOT EXISTS claims (
  id SERIAL PRIMARY KEY,
  urn TEXT NOT NULL,
  patient_name TEXT DEFAULT '',
  is_high_cost BOOLEAN DEFAULT false,
  status_latest TEXT DEFAULT '',
  created_by TEXT NOT NULL,
  entry_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  resolved BOOLEAN DEFAULT false
);

-- Migration for existing databases:
ALTER TABLE claims ADD COLUMN IF NOT EXISTS patient_name TEXT DEFAULT '';
ALTER TABLE claims ADD COLUMN IF NOT EXISTS is_high_cost BOOLEAN DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_claims_high_cost ON claims(is_high_cost);

-- Authorized staff usernames (admin-managed list for dropdown menus)
CREATE TABLE IF NOT EXISTS staff_users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_staff_users_name ON staff_users(name);

-- Status append log (one row per status update)
CREATE TABLE IF NOT EXISTS claim_status_log (
  id SERIAL PRIMARY KEY,
  claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  urn TEXT NOT NULL,
  status_text TEXT NOT NULL,
  user_name TEXT NOT NULL,
  role TEXT DEFAULT 'user',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Lifecycle events (resolved, un-resolved, attachment add/remove, created)
CREATE TABLE IF NOT EXISTS claim_events (
  id SERIAL PRIMARY KEY,
  claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  urn TEXT NOT NULL,
  event_type TEXT NOT NULL,
  detail TEXT DEFAULT '',
  user_name TEXT NOT NULL,
  role TEXT DEFAULT 'user',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- File attachments metadata
CREATE TABLE IF NOT EXISTS claim_attachments (
  id SERIAL PRIMARY KEY,
  claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  urn TEXT NOT NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ DEFAULT now()
);

-- Transactions (pharmacist entries)
CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  urn TEXT NOT NULL,
  first_name TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_by TEXT NOT NULL,
  entry_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Quick-status presets (admin-manageable)
CREATE TABLE IF NOT EXISTS status_presets (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ==================== INDEXES ====================

CREATE INDEX IF NOT EXISTS idx_claims_urn ON claims(urn);
CREATE INDEX IF NOT EXISTS idx_claims_resolved ON claims(resolved);
CREATE INDEX IF NOT EXISTS idx_claims_updated_at ON claims(updated_at);
CREATE INDEX IF NOT EXISTS idx_claims_entry_date ON claims(entry_date);
CREATE INDEX IF NOT EXISTS idx_claims_resolved_updated ON claims(resolved, updated_at);

CREATE INDEX IF NOT EXISTS idx_status_log_claim_id ON claim_status_log(claim_id);
CREATE INDEX IF NOT EXISTS idx_status_log_urn ON claim_status_log(urn);

CREATE INDEX IF NOT EXISTS idx_events_claim_id ON claim_events(claim_id);
CREATE INDEX IF NOT EXISTS idx_events_urn ON claim_events(urn);

CREATE INDEX IF NOT EXISTS idx_attachments_claim_id ON claim_attachments(claim_id);

CREATE INDEX IF NOT EXISTS idx_transactions_urn ON transactions(urn);
CREATE INDEX IF NOT EXISTS idx_transactions_entry_date ON transactions(entry_date);

-- ==================== SEED DATA ====================

-- Default quick-status presets
INSERT INTO status_presets (label, sort_order) VALUES
  ('Sent to insurance', 1),
  ('Called patient — no answer', 2),
  ('Called patient — left voicemail', 3),
  ('Waiting on doctor''s response', 4),
  ('Pre-auth requested', 5),
  ('Pre-auth approved', 6),
  ('Pre-auth denied', 7),
  ('Resubmitted claim', 8),
  ('Sent to patient', 9)
ON CONFLICT DO NOTHING;

-- ==================== STORAGE ====================
-- Note: Create a Supabase Storage bucket named "attachments" via the Supabase dashboard
-- with public access disabled. The app will upload files to: attachments/claims/{claim_id}/{filename}

-- ==================== RLS POLICIES ====================
-- For this app, we use a service role key from Netlify Functions,
-- so Row Level Security is bypassed. The auth layer is handled
-- by JWT validation in the Netlify Functions themselves.
-- If you want additional security, enable RLS and create policies.
