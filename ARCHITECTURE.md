# Pharmacy Tracker — Architecture Map

## Stack
- **Frontend:** React 19 + Vite + Tailwind CSS (`src/`)
- **Backend:** Netlify Functions (`netlify/functions/`, routed via `/api/*`)
- **Database:** Supabase PostgreSQL (`netlify/functions/_shared/supabase.js`)
- **Auth:** JWT in HttpOnly cookie (`auth.js`, `_shared/auth-middleware.js`, `_shared/admin-middleware.js`)

## Multi-Chain & Multi-Branch Model
- `chains`: isolated portals (`code`, `name`, `urn_label` = `URN`|`MRN`, `urn_length` INT, `hidden_tabs` JSONB, `tab_config` JSONB, `claim_filters` JSONB, `admin_password_hash`, `user_password_hash`)
- `branches`: per-chain branches (`chain_id`, `name`)
- `staff_users`: per-chain usernames with `branch_ids` JSONB (`[]` = unassigned = all branches)
- Scoping helper: `netlify/functions/_shared/branch-helper.js` (`getScope`, `checkStaffBranchPermission`, `validateUrn`)

## API Endpoints (`netlify/functions/`)
- `auth.js`: `/api/auth/login|logout|verify` (returns bootstrap: `branches`, `staff_users`, `presets`, `dashboard`, `urn_label`, `urn_length`, `hidden_tabs`, `tab_config`, `claim_filters`)
- `chains.js`: `/api/chains` (Super Admin CRUD including `urn_label` and `urn_length`)
- `branches.js`: `/api/branches` (GET/POST/DELETE branches; `PATCH ?id=X` rename branch; `PATCH ?settings=true` for `hidden_tabs`, `tab_config` & `claim_filters`)
- `names.js`: `/api/names` (GET/POST/PATCH/DELETE `staff_users`)
- `dashboard.js`: `/api/dashboard` (calls `get_dashboard_stats` RPC + throttled `cleanup_old_archives`)
- `claims.js`: `/api/claims` (GET/POST/PATCH/DELETE pending/resolved/not-actioned claims, incl. `is_high_cost`, `is_hdm`, and custom `tags` JSONB)
- `status-log.js`: `/api/status-log` (POST single or bulk claim updates)
- `attachments.js`: `/api/attachments` (claim file uploads via Supabase Storage; attachment UI removed in favor of streamlined flow)
- `transactions.js` & `transaction-updates.js`: `/api/transactions` (supports `?archive=true`, `PATCH ?action=close|reopen` with sign-off), `/api/transaction-updates` (locked when closed)
- `pending-stocks.js`: `/api/pending-stocks` (plus `?archive=true`, `PATCH ?action=append_medication`, and `PATCH ?action=bulk_archive|bulk_status`; preserves `flagged_by`/`flagged_available_at` on archive)
- `cancelled-deliveries.js`: `/api/cancelled-deliveries` (plus `?archive=true`; `POST ?action=batch` batch insert with intra-batch + DB dedup; `GET ?existing_orders=true` returns active+claimed order numbers for client-side duplicate set; `PATCH ?id=X&action=claim` copies all fields to `claimed_deliveries`; relaxed URN validation for non-standard URNs)
- `early-refills.js`: `/api/early-refills` (plus `?archive=true`)
- `branch-medications.js`: `/api/branch-medications` (plus `?archive=true`)
- `user-search.js`: `/api/user-search` (cross-panel `?user=` and `?urn=` global search)
- `analytics.js` (KPIs, Turnaround Time, Pharmacist Productivity, Branch Comparison, Hourly/Weekly Peak Volume, Cancelled Deliveries KPIs incl. `cancelledReasons` breakdown) & `audit-log.js` (claims, transactions & pending stocks lifecycle incl. `Stock Available` sign-off) & `history.js` (combined claims, transactions, pending stocks & cancelled deliveries) & `presets.js`

## Frontend (`src/`)
- `App.jsx`: Auth routing, `UrnLabelContext` (`urn_label` + `urn_length`), header Branch Switcher, customizable/reorderable lazy-loaded tabs
- `hooks/`: `useAuth.js`, `useBranches.js`, `useNames.js`, `useDashboard.js`, `useClaims.js`, `useTransactions.js`, `useUrnLabel.jsx` (`useUrnLabel`, `useUrnLength`, `useUrnConfig`), `useDarkMode.jsx`
- `utils/`: `dataCache.js` (SWR memory + sessionStorage cache), `exportExcel.js` (lazy `xlsx`), `dateHelpers.js`, `searchHelpers.js`, `claimFilters.js` (`DEFAULT_CLAIM_FILTERS`, `mergeClaimFilters`, `claimMatchesFilter`, `getClaimActiveFilters`), `cancelledExcelParser.js` (client-side Excel parse + header alias detection for batch import), `scanAudio.js` (Web Audio API chime for QR scan feedback)
- `components/`: `LoginPage`, `SuperAdminPortal`, `Dashboard`, `GlobalURNSearch` (also searches Order IDs across cancelled deliveries), `SearchFilterBar` (multi-select claim class filter dropdown), `CollapsibleArchiveSection`, `ConfirmActionModal`, `DuplicateURNWarning` (active URN confirmation & append to existing entry for Pending Claims & Pending Stocks), `BulkActionToolbar`, `QuickStatusPresets`, `StatusLogCell`, `TransactionUpdateCell`, `TabPending`, `TabResolved`, `TabNotActioned`, `TabTransactions`, `TabPendingStocks`, `TabCancelledDeliveries` (batch import with QR scan + inline single-entry form), `TabEarlyRefills`, `TabBranchMedications`, `TabAdminAnalytics` (incl. cancelled delivery KPIs, collapsible Top Cancellation Reasons & Daily Output & Progress Timeline), `TabAdminAuditLog` (includes collapsible Audit Log Entries, Staff Management per branch, Branch Management, Tab Customization, Claim Filters Management, and Status Presets), `URNHistoryModal` (incl. delivery events), `QrCameraScanner` (front camera QR scanner with BarcodeDetector + jsqr fallback), `CancelledBatchImportModal` (Excel upload, continuous QR scan, batch staging & submit)

## Database Schema Additions (Cancelled Deliveries Batch)
- `cancelled_deliveries`: added `order_number` (TEXT, unique per chain via index), `total_amount` (NUMERIC), `cancellation_reason` (TEXT; merged Notes+Reason)
- `claimed_deliveries`: added `order_number`, `total_amount`, `cancellation_reason`, `notes`, `created_by`
- Indexes: `idx_cd_order_number` on `cancelled_deliveries(order_number)`, `idx_claimed_order_number` on `claimed_deliveries(order_number)`
- Migration: `supabase-cancelled-batch-migration.sql`

## Database Schema Additions (Configurable Claim Filters)
- `chains`: added `claim_filters` (JSONB DEFAULT `'[]'::jsonb`) for per-chain filter definitions (renaming defaults + custom filters)
- `claims`: added `tags` (JSONB DEFAULT `'[]'::jsonb`) for custom filter keys assigned to claims
- Migration: `supabase-claim-filters-migration.sql`

## Database Schema Additions (Pending Stocks Audit)
- `pending_stocks_archive`: added `flagged_by` (TEXT), `flagged_available_at` (TIMESTAMPTZ) to retain "Marked Available" sign-off in audit log after acknowledgement
- Migration: `supabase-pending-stocks-audit-migration.sql`

## Dependencies
- `jsqr`: Fallback QR code decoder for browsers without native `BarcodeDetector` API (Firefox, Safari)
