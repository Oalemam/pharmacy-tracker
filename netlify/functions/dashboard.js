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
  const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  // Pending count
  const { count: pendingCount } = await supabase
    .from('claims')
    .select('*', { count: 'exact', head: true })
    .eq('resolved', false)
    .gte('entry_date', thirtyOneDaysAgo);

  // Not actioned count
  const { count: notActionedCount } = await supabase
    .from('claims')
    .select('*', { count: 'exact', head: true })
    .eq('resolved', false)
    .lt('updated_at', fortyEightHoursAgo)
    .gte('entry_date', thirtyOneDaysAgo);

  // Resolved today count (using claim_events where event_type = 'resolved' and created_at is today)
  const { count: resolvedTodayCount } = await supabase
    .from('claim_events')
    .select('*', { count: 'exact', head: true })
    .eq('event_type', 'resolved')
    .gte('created_at', todayStart)
    .lt('created_at', todayEnd);

  // Transactions today count
  const { count: transactionsTodayCount } = await supabase
    .from('transactions')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', todayStart)
    .lt('created_at', todayEnd);

  return jsonResponse({
    pending_count: pendingCount || 0,
    not_actioned_count: notActionedCount || 0,
    resolved_today_count: resolvedTodayCount || 0,
    transactions_today_count: transactionsTodayCount || 0,
  });
};

export const config = {
  path: '/api/dashboard',
};
