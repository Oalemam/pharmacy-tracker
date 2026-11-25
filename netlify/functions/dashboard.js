import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
  const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000)
    .toISOString().split('T')[0];
  const todayDate = now.toISOString().split('T')[0];
  const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  // Execute count queries in parallel for maximum speed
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
    supabase
      .from('claims')
      .select('*', { count: 'exact', head: true })
      .eq('resolved', false)
      .gte('entry_date', thirtyOneDaysAgo),
    supabase
      .from('claims')
      .select('*', { count: 'exact', head: true })
      .eq('resolved', false)
      .lt('updated_at', fortyEightHoursAgo)
      .gte('entry_date', thirtyOneDaysAgo),
    supabase
      .from('claim_events')
      .select('*', { count: 'exact', head: true })
      .eq('event_type', 'resolved')
      .gte('created_at', todayStart)
      .lt('created_at', todayEnd),
    supabase
      .from('transactions')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', todayStart)
      .lt('created_at', todayEnd),
    supabase
      .from('pending_stocks')
      .select('*', { count: 'exact', head: true })
      .in('status', ['pending', 'available']),
    supabase
      .from('pending_stocks')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'available'),
    supabase
      .from('cancelled_deliveries')
      .select('*', { count: 'exact', head: true }),
    supabase
      .from('early_refills')
      .select('*', { count: 'exact', head: true })
      .in('status', ['upcoming', 'due']),
    supabase
      .from('early_refills')
      .select('*', { count: 'exact', head: true })
      .in('status', ['upcoming', 'due'])
      .lte('submission_date', todayDate),
    supabase
      .from('branch_medications')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending'),
  ]);

  const response = jsonResponse({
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
  });

  // Non-blocking lazy cleanup fallback (fires even if pg_cron is unavailable)
  supabase.rpc('cleanup_old_archives').then(() => {}).catch(() => {});

  return response;
};

export const config = {
  path: '/api/dashboard',
};
