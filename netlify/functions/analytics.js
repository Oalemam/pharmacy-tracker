import { supabase } from './_shared/supabase.js';
import { requireAdmin } from './_shared/admin-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  let auth;
  try {
    auth = requireAdmin(req);
  } catch (res) {
    return res;
  }

  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);

  const url = new URL(req.url);
  const fromDate = url.searchParams.get('from');
  const toDate = url.searchParams.get('to');
  const userFilter = url.searchParams.get('user');
  const branchIdParam = url.searchParams.get('branch_id');
  const chainId = auth.chain_id;
  const branchId = branchIdParam && branchIdParam !== 'all' ? Number(branchIdParam) : null;

  let claimsQuery = supabase
    .from('claims')
    .select('id, urn, created_by, entry_date, resolved, is_high_cost, branch_id, branches(name), created_at, updated_at')
    .eq('chain_id', chainId);
  if (branchId) claimsQuery = claimsQuery.eq('branch_id', branchId);
  if (fromDate) claimsQuery = claimsQuery.gte('entry_date', fromDate);
  if (toDate) claimsQuery = claimsQuery.lte('entry_date', toDate);
  if (userFilter) claimsQuery = claimsQuery.eq('created_by', userFilter);

  let eventsQuery = supabase.from('claim_events').select('*').eq('chain_id', chainId);
  if (branchId) eventsQuery = eventsQuery.eq('branch_id', branchId);
  if (fromDate) eventsQuery = eventsQuery.gte('created_at', fromDate);
  if (toDate) eventsQuery = eventsQuery.lte('created_at', toDate + 'T23:59:59Z');
  if (userFilter) eventsQuery = eventsQuery.eq('user_name', userFilter);

  let statusQuery = supabase.from('claim_status_log').select('id, user_name, created_at').eq('chain_id', chainId);
  if (branchId) statusQuery = statusQuery.eq('branch_id', branchId);
  if (fromDate) statusQuery = statusQuery.gte('created_at', fromDate);
  if (toDate) statusQuery = statusQuery.lte('created_at', toDate + 'T23:59:59Z');
  if (userFilter) statusQuery = statusQuery.eq('user_name', userFilter);

  const [
    { data: claims, error: claimsError },
    { data: events, error: eventsError },
    { data: statusLogs, error: statusError }
  ] = await Promise.all([claimsQuery, eventsQuery, statusQuery]);

  if (claimsError) return errorResponse(claimsError.message, 500);
  if (eventsError) return errorResponse(eventsError.message, 500);
  if (statusError) return errorResponse(statusError.message, 500);

  const totalClaims = (claims || []).length;
  const resolvedClaims = (claims || []).filter((c) => c.resolved).length;
  const pendingClaims = totalClaims - resolvedClaims;
  const highCostCount = (claims || []).filter((c) => c.is_high_cost).length;

  const resolutionEvents = (events || []).filter((e) => e.event_type === 'resolved');
  const totalResolvedActions = resolutionEvents.length;
  const totalStatusUpdates = (statusLogs || []).length;

  // Group performance by User
  const userStats = {};
  (claims || []).forEach((c) => {
    const user = c.created_by || 'Unknown';
    if (!userStats[user]) {
      userStats[user] = { user, claimsCreated: 0, claimsResolved: 0, statusUpdates: 0, highCostCreated: 0 };
    }
    userStats[user].claimsCreated += 1;
    if (c.is_high_cost) userStats[user].highCostCreated += 1;
  });
  resolutionEvents.forEach((e) => {
    const user = e.user_name || 'Unknown';
    if (!userStats[user]) {
      userStats[user] = { user, claimsCreated: 0, claimsResolved: 0, statusUpdates: 0, highCostCreated: 0 };
    }
    userStats[user].claimsResolved += 1;
  });
  (statusLogs || []).forEach((s) => {
    const user = s.user_name || 'Unknown';
    if (!userStats[user]) {
      userStats[user] = { user, claimsCreated: 0, claimsResolved: 0, statusUpdates: 0, highCostCreated: 0 };
    }
    userStats[user].statusUpdates += 1;
  });

  // Group performance by Branch
  const branchStats = {};
  (claims || []).forEach((c) => {
    const bName = c.branches?.name || 'Unassigned';
    if (!branchStats[bName]) {
      branchStats[bName] = { branch: bName, claimsCreated: 0, claimsResolved: 0, claimsPending: 0 };
    }
    branchStats[bName].claimsCreated += 1;
    if (c.resolved) branchStats[bName].claimsResolved += 1;
    else branchStats[bName].claimsPending += 1;
  });

  // Daily volume trend
  const dailyBreakdown = {};
  (claims || []).forEach((c) => {
    const date = c.entry_date || c.created_at?.split('T')[0];
    if (date) {
      if (!dailyBreakdown[date]) dailyBreakdown[date] = { date, created: 0, resolved: 0 };
      dailyBreakdown[date].created += 1;
    }
  });
  resolutionEvents.forEach((e) => {
    const date = e.created_at?.split('T')[0];
    if (date) {
      if (!dailyBreakdown[date]) dailyBreakdown[date] = { date, created: 0, resolved: 0 };
      dailyBreakdown[date].resolved += 1;
    }
  });

  const dailyTrend = Object.values(dailyBreakdown).sort((a, b) => b.date.localeCompare(a.date));

  return jsonResponse({
    summary: {
      totalClaims,
      resolvedClaims,
      pendingClaims,
      highCostCount,
      resolutionRate: totalClaims > 0 ? Math.round((resolvedClaims / totalClaims) * 100) : 0,
      totalResolvedActions,
      totalStatusUpdates,
    },
    users: Object.values(userStats).sort((a, b) => b.claimsCreated - a.claimsCreated),
    branches: Object.values(branchStats).sort((a, b) => b.claimsCreated - a.claimsCreated),
    dailyTrend,
  });
};

export const config = {
  path: '/api/analytics',
};
