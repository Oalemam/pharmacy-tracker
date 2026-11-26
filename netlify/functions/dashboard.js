import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { getScope } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

let lastCleanupAt = 0;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export async function fetchDashboardStats(chainId, branchId = null) {
  // Primary fast path: 1 Postgres RPC round-trip
  const { data: rpcData, error: rpcError } = await supabase.rpc('get_dashboard_stats', {
    p_chain_id: chainId,
    p_branch_id: branchId || null,
  });

  if (!rpcError && rpcData) {
    return rpcData;
  }

  // Fallback if SQL RPC hasn't been created yet
  const applyScope = (q) => {
    let scoped = q.eq('chain_id', chainId);
    if (branchId) scoped = scoped.eq('branch_id', branchId);
    return scoped;
  };

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
  const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const todayDate = now.toISOString().split('T')[0];
  const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  const [
    { count: pendingCount },
    { count: notActionedCount },
    { count: resolvedTodayCount },
    { count: transactionsTodayCount },
    { count: pendingStocksCount },
    { count: pendingStocksAvailableCount },
    { count: cancelledDeliveriesCount },
    { count: earlyRefillsCount },
    { count: earlyRefillsDueCount },
    { count: branchMedsCount },
  ] = await Promise.all([
    applyScope(supabase.from('claims').select('*', { count: 'exact', head: true }).eq('resolved', false).gte('entry_date', thirtyOneDaysAgo)),
    applyScope(supabase.from('claims').select('*', { count: 'exact', head: true }).eq('resolved', false).lt('updated_at', fortyEightHoursAgo).gte('entry_date', thirtyOneDaysAgo)),
    applyScope(supabase.from('claim_events').select('*', { count: 'exact', head: true }).eq('event_type', 'resolved').gte('created_at', todayStart).lt('created_at', todayEnd)),
    applyScope(supabase.from('transactions').select('*', { count: 'exact', head: true }).gte('created_at', todayStart).lt('created_at', todayEnd)),
    applyScope(supabase.from('pending_stocks').select('*', { count: 'exact', head: true }).in('status', ['pending', 'available'])),
    applyScope(supabase.from('pending_stocks').select('*', { count: 'exact', head: true }).eq('status', 'available')),
    applyScope(supabase.from('cancelled_deliveries').select('*', { count: 'exact', head: true })),
    applyScope(supabase.from('early_refills').select('*', { count: 'exact', head: true }).in('status', ['upcoming', 'due'])),
    applyScope(supabase.from('early_refills').select('*', { count: 'exact', head: true }).in('status', ['upcoming', 'due']).lte('submission_date', todayDate)),
    applyScope(supabase.from('branch_medications').select('*', { count: 'exact', head: true }).eq('status', 'pending')),
  ]);

  return {
    pending_count: pendingCount || 0,
    not_actioned_count: notActionedCount || 0,
    resolved_today_count: resolvedTodayCount || 0,
    transactions_today_count: transactionsTodayCount || 0,
    pending_stocks_count: pendingStocksCount || 0,
    pending_stocks_available_count: pendingStocksAvailableCount || 0,
    cancelled_deliveries_count: cancelledDeliveriesCount || 0,
    early_refills_count: earlyRefillsCount || 0,
    early_refills_due_count: earlyRefillsDueCount || 0,
    branch_medications_count: branchMedsCount || 0,
  };
}

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);
  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);
  if (!auth.chain_id) return errorResponse('No chain associated with session', 400);

  const { chainId, branchId } = getScope(req, auth);
  const stats = await fetchDashboardStats(chainId, branchId);

  // Throttled lazy cleanup fallback (at most once every 12 hours per warm container)
  if (Date.now() - lastCleanupAt > TWELVE_HOURS_MS) {
    lastCleanupAt = Date.now();
    supabase.rpc('cleanup_old_archives').then(() => {}).catch(() => {});
  }

  return jsonResponse(stats);
};

export const config = {
  path: '/api/dashboard',
};
