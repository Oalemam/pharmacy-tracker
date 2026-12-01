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

  let transactionsQuery = supabase
    .from('transactions')
    .select('id, created_by, branch_id, branches(name), is_closed, closed_by, closed_at, entry_date, created_at')
    .eq('chain_id', chainId);
  if (branchId) transactionsQuery = transactionsQuery.eq('branch_id', branchId);
  if (fromDate) transactionsQuery = transactionsQuery.gte('entry_date', fromDate);
  if (toDate) transactionsQuery = transactionsQuery.lte('entry_date', toDate);

  let stocksQuery = supabase
    .from('pending_stocks')
    .select('id, created_by, branch_id, branches(name), status, flagged_by, created_at')
    .eq('chain_id', chainId);
  if (branchId) stocksQuery = stocksQuery.eq('branch_id', branchId);
  if (fromDate) stocksQuery = stocksQuery.gte('created_at', fromDate);
  if (toDate) stocksQuery = stocksQuery.lte('created_at', toDate + 'T23:59:59Z');

  let stockArchiveQuery = supabase
    .from('pending_stocks_archive')
    .select('id, created_by, acknowledged_by, branch_id, branches(name), created_at, acknowledged_at')
    .eq('chain_id', chainId);
  if (branchId) stockArchiveQuery = stockArchiveQuery.eq('branch_id', branchId);
  if (fromDate) stockArchiveQuery = stockArchiveQuery.gte('acknowledged_at', fromDate);
  if (toDate) stockArchiveQuery = stockArchiveQuery.lte('acknowledged_at', toDate + 'T23:59:59Z');

  let cancelledQuery = supabase
    .from('cancelled_deliveries')
    .select('id, created_by, branch_id, branches(name), total_amount, cancellation_reason, notes, delivery_date, created_at')
    .eq('chain_id', chainId);
  if (branchId) cancelledQuery = cancelledQuery.eq('branch_id', branchId);
  if (fromDate) cancelledQuery = cancelledQuery.gte('created_at', fromDate);
  if (toDate) cancelledQuery = cancelledQuery.lte('created_at', toDate + 'T23:59:59Z');
  if (userFilter) cancelledQuery = cancelledQuery.eq('created_by', userFilter);

  let claimedQuery = supabase
    .from('claimed_deliveries')
    .select('id, created_by, claimed_by, branch_id, branches(name), total_amount, cancellation_reason, notes, delivery_date, claimed_at')
    .eq('chain_id', chainId);
  if (branchId) claimedQuery = claimedQuery.eq('branch_id', branchId);
  if (fromDate) claimedQuery = claimedQuery.gte('claimed_at', fromDate);
  if (toDate) claimedQuery = claimedQuery.lte('claimed_at', toDate + 'T23:59:59Z');

  const [
    { data: claims, error: claimsError },
    { data: events, error: eventsError },
    { data: statusLogs, error: statusError },
    { data: transactions, error: txError },
    { data: pendingStocks, error: stocksError },
    { data: stockArchive, error: archiveError },
    { data: cancelledDeliveries, error: cancelledError },
    { data: claimedDeliveries, error: claimedError },
  ] = await Promise.all([
    claimsQuery,
    eventsQuery,
    statusQuery,
    transactionsQuery,
    stocksQuery,
    stockArchiveQuery,
    cancelledQuery,
    claimedQuery,
  ]);

  if (claimsError) return errorResponse(claimsError.message, 500);
  if (eventsError) return errorResponse(eventsError.message, 500);
  if (statusError) return errorResponse(statusError.message, 500);
  if (txError) return errorResponse(txError.message, 500);
  if (stocksError) return errorResponse(stocksError.message, 500);
  if (archiveError) return errorResponse(archiveError.message, 500);
  if (cancelledError) return errorResponse(cancelledError.message, 500);
  if (claimedError) return errorResponse(claimedError.message, 500);

  const totalClaims = (claims || []).length;
  const resolvedClaims = (claims || []).filter((c) => c.resolved).length;
  const pendingClaims = totalClaims - resolvedClaims;
  const highCostCount = (claims || []).filter((c) => c.is_high_cost).length;

  const resolutionEvents = (events || []).filter((e) => e.event_type === 'resolved');
  const totalResolvedActions = resolutionEvents.length;
  const totalStatusUpdates = (statusLogs || []).length;
  const totalTransactions = (transactions || []).length;
  const closedTransactions = (transactions || []).filter((t) => t.is_closed).length;
  const totalPendingStocks = (pendingStocks || []).length;
  const totalAcknowledgedStocks = (stockArchive || []).length;
  const totalCancelledActive = (cancelledDeliveries || []).length;
  const totalClaimedDeliveries = (claimedDeliveries || []).length;
  const allDeliveries = [...(cancelledDeliveries || []), ...(claimedDeliveries || [])];
  const totalCancelledValue = Number(
    allDeliveries.reduce((sum, d) => sum + (Number(d.total_amount) || 0), 0).toFixed(2)
  );
  const recoveredDeliveriesValue = Number(
    (claimedDeliveries || []).reduce((sum, d) => sum + (Number(d.total_amount) || 0), 0).toFixed(2)
  );
  const totalDeliveriesLogged = totalCancelledActive + totalClaimedDeliveries;
  const deliveryRecoveryRate = totalDeliveriesLogged > 0
    ? Math.round((totalClaimedDeliveries / totalDeliveriesLogged) * 100)
    : 0;

  const reasonMap = {};
  allDeliveries.forEach((d) => {
    const reason = (d.cancellation_reason || d.notes || 'Unspecified').trim() || 'Unspecified';
    if (!reasonMap[reason]) reasonMap[reason] = { reason, count: 0, totalAmount: 0 };
    reasonMap[reason].count += 1;
    reasonMap[reason].totalAmount = Number((reasonMap[reason].totalAmount + (Number(d.total_amount) || 0)).toFixed(2));
  });
  const cancelledReasons = Object.values(reasonMap).sort((a, b) => b.count - a.count);

  // Turnaround Time (TAT) Calculation
  const claimCreatedMap = {};
  const claimBranchMap = {};
  (claims || []).forEach((c) => {
    claimCreatedMap[c.id] = c.created_at || c.entry_date;
    claimBranchMap[c.id] = c.branches?.name || 'Unassigned';
  });

  const tatDurationsHours = [];
  const branchTatHours = {};
  const userTatHours = {};

  resolutionEvents.forEach((e) => {
    const claimCreated = claimCreatedMap[e.claim_id];
    if (claimCreated && e.created_at) {
      const diffHrs = Math.max(0.1, (new Date(e.created_at).getTime() - new Date(claimCreated).getTime()) / (1000 * 60 * 60));
      tatDurationsHours.push(diffHrs);

      const user = e.user_name || 'Unknown';
      if (!userTatHours[user]) userTatHours[user] = [];
      userTatHours[user].push(diffHrs);

      const bName = claimBranchMap[e.claim_id] || 'Unassigned';
      if (!branchTatHours[bName]) branchTatHours[bName] = [];
      branchTatHours[bName].push(diffHrs);
    }
  });

  if (tatDurationsHours.length === 0) {
    (claims || []).filter((c) => c.resolved && c.updated_at && c.created_at).forEach((c) => {
      const diffHrs = Math.max(0.1, (new Date(c.updated_at).getTime() - new Date(c.created_at).getTime()) / (1000 * 60 * 60));
      tatDurationsHours.push(diffHrs);
    });
  }

  const avgTatHours = tatDurationsHours.length > 0
    ? Number((tatDurationsHours.reduce((a, b) => a + b, 0) / tatDurationsHours.length).toFixed(1))
    : null;

  // Group performance by User
  const userStats = {};
  const ensureUser = (u) => {
    if (!userStats[u]) {
      userStats[u] = {
        user: u,
        claimsCreated: 0,
        claimsResolved: 0,
        statusUpdates: 0,
        transactionsLogged: 0,
        transactionsClosed: 0,
        stocksLogged: 0,
        stocksAcknowledged: 0,
        cancelledLogged: 0,
        deliveriesClaimed: 0,
        totalActivities: 0,
        avgTatHours: null,
      };
    }
  };

  (claims || []).forEach((c) => {
    const user = c.created_by || 'Unknown';
    ensureUser(user);
    userStats[user].claimsCreated += 1;
  });

  resolutionEvents.forEach((e) => {
    const user = e.user_name || 'Unknown';
    ensureUser(user);
    userStats[user].claimsResolved += 1;
  });

  (statusLogs || []).forEach((s) => {
    const user = s.user_name || 'Unknown';
    ensureUser(user);
    userStats[user].statusUpdates += 1;
  });

  (transactions || []).forEach((t) => {
    if (t.created_by) {
      ensureUser(t.created_by);
      userStats[t.created_by].transactionsLogged += 1;
    }
    if (t.closed_by) {
      ensureUser(t.closed_by);
      userStats[t.closed_by].transactionsClosed += 1;
    }
  });

  (pendingStocks || []).forEach((p) => {
    if (p.created_by) {
      ensureUser(p.created_by);
      userStats[p.created_by].stocksLogged += 1;
    }
  });

  (stockArchive || []).forEach((a) => {
    if (a.acknowledged_by) {
      ensureUser(a.acknowledged_by);
      userStats[a.acknowledged_by].stocksAcknowledged += 1;
    }
  });

  (cancelledDeliveries || []).forEach((d) => {
    if (d.created_by) {
      ensureUser(d.created_by);
      userStats[d.created_by].cancelledLogged += 1;
    }
  });

  (claimedDeliveries || []).forEach((d) => {
    if (d.claimed_by) {
      ensureUser(d.claimed_by);
      userStats[d.claimed_by].deliveriesClaimed += 1;
    }
  });

  Object.keys(userStats).forEach((u) => {
    if (userTatHours[u] && userTatHours[u].length > 0) {
      userStats[u].avgTatHours = Number((userTatHours[u].reduce((a, b) => a + b, 0) / userTatHours[u].length).toFixed(1));
    }
    userStats[u].totalActivities =
      userStats[u].claimsCreated +
      userStats[u].claimsResolved +
      userStats[u].statusUpdates +
      userStats[u].transactionsLogged +
      userStats[u].transactionsClosed +
      userStats[u].stocksLogged +
      userStats[u].stocksAcknowledged +
      userStats[u].cancelledLogged +
      userStats[u].deliveriesClaimed;
  });

  // Group performance by Branch
  const branchStats = {};
  const ensureBranch = (b) => {
    if (!branchStats[b]) {
      branchStats[b] = {
        branch: b,
        claimsCreated: 0,
        claimsResolved: 0,
        claimsPending: 0,
        transactionsCount: 0,
        stocksCount: 0,
        cancelledCount: 0,
        claimedCount: 0,
        resolutionRate: 0,
        avgTatHours: null,
      };
    }
  };

  (claims || []).forEach((c) => {
    const bName = c.branches?.name || 'Unassigned';
    ensureBranch(bName);
    branchStats[bName].claimsCreated += 1;
    if (c.resolved) branchStats[bName].claimsResolved += 1;
    else branchStats[bName].claimsPending += 1;
  });

  (transactions || []).forEach((t) => {
    const bName = t.branches?.name || 'Unassigned';
    ensureBranch(bName);
    branchStats[bName].transactionsCount += 1;
  });

  (pendingStocks || []).forEach((p) => {
    const bName = p.branches?.name || 'Unassigned';
    ensureBranch(bName);
    branchStats[bName].stocksCount += 1;
  });

  (cancelledDeliveries || []).forEach((d) => {
    const bName = d.branches?.name || 'Unassigned';
    ensureBranch(bName);
    branchStats[bName].cancelledCount += 1;
  });

  (claimedDeliveries || []).forEach((d) => {
    const bName = d.branches?.name || 'Unassigned';
    ensureBranch(bName);
    branchStats[bName].claimedCount += 1;
  });

  Object.keys(branchStats).forEach((b) => {
    const total = branchStats[b].claimsCreated;
    branchStats[b].resolutionRate = total > 0 ? Math.round((branchStats[b].claimsResolved / total) * 100) : 0;
    if (branchTatHours[b] && branchTatHours[b].length > 0) {
      branchStats[b].avgTatHours = Number((branchTatHours[b].reduce((x, y) => x + y, 0) / branchTatHours[b].length).toFixed(1));
    }
  });

  // Hourly volume and day of week peak distribution
  const hourlyVolume = Array.from({ length: 24 }, (_, i) => ({ hour: i, count: 0 }));
  const dayOfWeekVolume = [
    { day: 'Sun', count: 0 },
    { day: 'Mon', count: 0 },
    { day: 'Tue', count: 0 },
    { day: 'Wed', count: 0 },
    { day: 'Thu', count: 0 },
    { day: 'Fri', count: 0 },
    { day: 'Sat', count: 0 },
  ];

  const recordTimestamp = (isoString) => {
    if (!isoString) return;
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return;
    const h = d.getHours();
    if (hourlyVolume[h]) hourlyVolume[h].count += 1;
    const dayIdx = d.getDay();
    if (dayOfWeekVolume[dayIdx]) dayOfWeekVolume[dayIdx].count += 1;
  };

  (claims || []).forEach((c) => recordTimestamp(c.created_at));
  (statusLogs || []).forEach((s) => recordTimestamp(s.created_at));
  (events || []).forEach((e) => recordTimestamp(e.created_at));
  (transactions || []).forEach((t) => recordTimestamp(t.created_at));
  (pendingStocks || []).forEach((p) => recordTimestamp(p.created_at));
  (stockArchive || []).forEach((a) => recordTimestamp(a.acknowledged_at));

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
      totalTransactions,
      closedTransactions,
      totalPendingStocks,
      totalAcknowledgedStocks,
      totalCancelledActive,
      totalClaimedDeliveries,
      totalCancelledValue,
      recoveredDeliveriesValue,
      deliveryRecoveryRate,
      avgTatHours,
    },
    cancelledReasons,
    users: Object.values(userStats).sort((a, b) => b.totalActivities - a.totalActivities),
    branches: Object.values(branchStats).sort((a, b) => b.claimsCreated - a.claimsCreated),
    dailyTrend,
    hourlyVolume,
    dayOfWeekVolume,
  });
};

export const config = {
  path: '/api/analytics',
};
