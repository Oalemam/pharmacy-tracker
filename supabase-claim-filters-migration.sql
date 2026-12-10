-- ============================================================
-- CLAIM FILTERS & CUSTOM TAGS MIGRATION (Idempotent)
-- Run in Supabase SQL Editor before deploying backend/frontend
-- ============================================================

-- 1. Store per-chain configurable claim filters (renamable + custom filters)
ALTER TABLE chains ADD COLUMN IF NOT EXISTS claim_filters JSONB DEFAULT '[]'::jsonb;

-- 2. Store custom filter keys on individual claims
ALTER TABLE claims ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb;
