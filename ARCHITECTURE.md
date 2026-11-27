# Pharmacy Tracker — Architecture Map

## Stack
- **Frontend:** React 19 + Vite + Tailwind CSS (`src/`)
- **Backend:** Netlify Functions (`netlify/functions/`, routed via `/api/*`)
- **Database:** Supabase PostgreSQL (`netlify/functions/_shared/supabase.js`)
- **Auth:** JWT in HttpOnly cookie (`auth.js`, `_shared/auth-middleware.js`, `_shared/admin-middleware.js`)

## Multi-Chain & Multi-Branch Model
- `chains`: isolated portals (`code`, `name`, `urn_label` = `URN`|`MRN`, `urn_length` INT, `hidden_tabs` JSONB, `tab_config` JSONB, `admin_password_hash`, `user_password_hash`)
- `branches`: per-chain branches (`chain_id`, `name`)
- `staff_users`: per-chain usernames with `branch_ids` JSONB (`[]` = unassigned = all branches)
- Scoping helper: `netlify/functions/_shared/branch-helper.js` (`getScope`, `checkStaffBranchPermission`, `validateUrn`)

## API Endpoints (`netlify/functions/`)
- `auth.js`: `/api/auth/login|logout|verify` (returns bootstrap: `branches`, `staff_users`, `presets`, `dashboard`, `urn_label`, `urn_length`, `hidden_tabs`, `tab_config`)
- `chains.js`: `/api/chains` (Super Admin CRUD including `urn_label` and `urn_length`)
- `branches.js`: `/api/branches` (GET/POST/DELETE branches; `PATCH ?id=X` rename branch; `PATCH ?settings=true` for `hidden_tabs` & `tab_config`)
- `names.js`: `/api/names` (GET/POST/PATCH/DELETE `staff_users`)
- `dashboard.js`: `/api/dashboard` (calls `get_dashboard_stats` RPC + throttled `cleanup_old_archives`)
- `claims.js`: `/api/claims` (GET/POST/PATCH/DELETE pending/resolved/not-actioned claims)
- `status-log.js`: `/api/status-log` (POST single or bulk claim updates)
- `attachments.js`: `/api/attachments` (claim file uploads via Supabase Storage; attachment UI removed in favor of streamlined flow)
- `transactions.js` & `transaction-updates.js`: `/api/transactions` (supports `?archive=true`, `PATCH ?action=close|reopen` with sign-off), `/api/transaction-updates` (locked when closed)
- `pending-stocks.js`: `/api/pending-stocks` (plus `?archive=true`, `PATCH ?action=append_medication`, and `PATCH ?action=bulk_archive|bulk_status`)
- `cancelled-deliveries.js`: `/api/cancelled-deliveries` (plus `?archive=true`)
- `early-refills.js`: `/api/early-refills` (plus `?archive=true`)
- `branch-medications.js`: `/api/branch-medications` (plus `?archive=true`)
- `user-search.js`: `/api/user-search` (cross-panel `?user=` and `?urn=` global search)
- `analytics.js` (KPIs, Turnaround Time, Pharmacist Productivity, Branch Comparison, Hourly/Weekly Peak Volume) & `audit-log.js` & `history.js` (combined claims, transactions & pending stocks) & `presets.js`

## Frontend (`src/`)
- `App.jsx`: Auth routing, `UrnLabelContext` (`urn_label` + `urn_length`), header Branch Switcher, customizable/reorderable lazy-loaded tabs
- `hooks/`: `useAuth.js`, `useBranches.js`, `useNames.js`, `useDashboard.js`, `useClaims.js`, `useTransactions.js`, `useUrnLabel.jsx` (`useUrnLabel`, `useUrnLength`, `useUrnConfig`), `useDarkMode.jsx`
- `utils/`: `dataCache.js` (SWR memory + sessionStorage cache), `exportExcel.js` (lazy `xlsx`), `dateHelpers.js`, `searchHelpers.js`
- `components/`: `LoginPage`, `SuperAdminPortal`, `Dashboard`, `GlobalURNSearch`, `SearchFilterBar`, `CollapsibleArchiveSection`, `ConfirmActionModal`, `DuplicateURNWarning` (active URN confirmation & append to existing entry for Pending Claims & Pending Stocks), `BulkActionToolbar`, `QuickStatusPresets`, `StatusLogCell`, `TransactionUpdateCell`, `TabPending`, `TabResolved`, `TabNotActioned`, `TabTransactions`, `TabPendingStocks`, `TabCancelledDeliveries`, `TabEarlyRefills`, `TabBranchMedications`, `TabAdminAnalytics`, `TabAdminAuditLog` (includes Audit Log, Staff Management per branch, Branch Management, Tab Customization, and Status Presets), `URNHistoryModal`
