-- Preserve Pending Stock "Mark Available" sign-off in archive for audit trail
ALTER TABLE pending_stocks_archive
  ADD COLUMN IF NOT EXISTS flagged_by TEXT,
  ADD COLUMN IF NOT EXISTS flagged_available_at TIMESTAMPTZ;
