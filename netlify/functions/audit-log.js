import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (auth.role !== 'admin') {
    return errorResponse('Admin access required', 403);
  }

  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);

  const url = new URL(req.url);
  const fromDate = url.searchParams.get('from');
  const toDate = url.searchParams.get('to');
  const search = url.searchParams.get('search');
  const branchIdParam = url.searchParams.get('branch_id');
  const chainId = auth.chain_id;
  const branchId = branchIdParam && branchIdParam !== 'all' ? Number(branchIdParam) : null;

  // Gather all activity from multiple tables
  const timeline = [];

  // Status logs, Events, Transactions, and Pending Stocks in parallel
  let statusQuery = supabase.from('claim_status_log').select('*').eq('chain_id', chainId).order('created_at', { ascending: false }).limit(200);
  if (branchId) statusQuery = statusQuery.eq('branch_id', branchId);
  if (fromDate) statusQuery = statusQuery.gte('created_at', fromDate);
  if (toDate) statusQuery = statusQuery.lte('created_at', toDate + 'T23:59:59Z');

  let eventsQuery = supabase.from('claim_events').select('*').eq('chain_id', chainId).order('created_at', { ascending: false }).limit(200);
  if (branchId) eventsQuery = eventsQuery.eq('branch_id', branchId);
  if (fromDate) eventsQuery = eventsQuery.gte('created_at', fromDate);
  if (toDate) eventsQuery = eventsQuery.lte('created_at', toDate + 'T23:59:59Z');

  let txQuery = supabase.from('transactions').select('*').eq('chain_id', chainId).order('created_at', { ascending: false }).limit(200);
  if (branchId) txQuery = txQuery.eq('branch_id', branchId);
  if (fromDate) txQuery = txQuery.gte('created_at', fromDate);
  if (toDate) txQuery = txQuery.lte('created_at', toDate + 'T23:59:59Z');

  let stockAvailQuery = supabase
    .from('pending_stocks')
    .select('*')
    .eq('chain_id', chainId)
    .not('flagged_available_at', 'is', null)
    .order('flagged_available_at', { ascending: false })
    .limit(200);
  if (branchId) stockAvailQuery = stockAvailQuery.eq('branch_id', branchId);
  if (fromDate) stockAvailQuery = stockAvailQuery.gte('flagged_available_at', fromDate);
  if (toDate) stockAvailQuery = stockAvailQuery.lte('flagged_available_at', toDate + 'T23:59:59Z');

  let stockCreatedQuery = supabase
    .from('pending_stocks')
    .select('*')
    .eq('chain_id', chainId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (branchId) stockCreatedQuery = stockCreatedQuery.eq('branch_id', branchId);
  if (fromDate) stockCreatedQuery = stockCreatedQuery.gte('created_at', fromDate);
  if (toDate) stockCreatedQuery = stockCreatedQuery.lte('created_at', toDate + 'T23:59:59Z');

  let stockArchiveQuery = supabase
    .from('pending_stocks_archive')
    .select('*')
    .eq('chain_id', chainId)
    .order('acknowledged_at', { ascending: false })
    .limit(200);
  if (branchId) stockArchiveQuery = stockArchiveQuery.eq('branch_id', branchId);
  if (fromDate) stockArchiveQuery = stockArchiveQuery.gte('acknowledged_at', fromDate);
  if (toDate) stockArchiveQuery = stockArchiveQuery.lte('acknowledged_at', toDate + 'T23:59:59Z');

  const [
    { data: statusLogs },
    { data: events },
    { data: transactions },
    { data: stockAvail },
    { data: stockCreated },
    { data: stockArchive },
  ] = await Promise.all([
    statusQuery,
    eventsQuery,
    txQuery,
    stockAvailQuery,
    stockCreatedQuery,
    stockArchiveQuery,
  ]);

  (statusLogs || []).forEach((log) => {
    timeline.push({
      type: 'Status Update',
      timestamp: log.created_at,
      user_name: log.user_name,
      role: log.role,
      urn: log.urn,
      detail: log.status_text,
    });
  });

  (events || []).forEach((evt) => {
    timeline.push({
      type: evt.event_type.charAt(0).toUpperCase() + evt.event_type.slice(1).replace('_', ' '),
      timestamp: evt.created_at,
      user_name: evt.user_name,
      role: evt.role,
      urn: evt.urn,
      detail: evt.detail,
    });
  });

  (transactions || []).forEach((tx) => {
    timeline.push({
      type: 'Transaction Created',
      timestamp: tx.created_at,
      user_name: tx.created_by,
      role: 'user',
      urn: tx.urn,
      detail: `${tx.first_name} - ${tx.description}`,
    });
  });

  (stockAvail || []).forEach((s) => {
    timeline.push({
      type: 'Stock Available',
      timestamp: s.flagged_available_at,
      user_name: s.flagged_by || 'Staff',
      role: 'user',
      urn: s.urn,
      detail: `Marked Available: ${s.medication}${s.patient_name ? ` (${s.patient_name})` : ''}`,
    });
  });

  (stockCreated || []).forEach((s) => {
    timeline.push({
      type: 'Stock Logged',
      timestamp: s.created_at,
      user_name: s.created_by || 'Staff',
      role: 'user',
      urn: s.urn,
      detail: `Pending Stock logged: ${s.medication}${s.patient_name ? ` (${s.patient_name})` : ''}`,
    });
  });

  (stockArchive || []).forEach((s) => {
    if (s.flagged_available_at) {
      const availDate = new Date(s.flagged_available_at);
      const inRange =
        (!fromDate || availDate >= new Date(fromDate)) &&
        (!toDate || availDate <= new Date(toDate + 'T23:59:59Z'));
      if (inRange) {
        timeline.push({
          type: 'Stock Available',
          timestamp: s.flagged_available_at,
          user_name: s.flagged_by || 'Staff',
          role: 'user',
          urn: s.urn,
          detail: `Marked Available: ${s.medication}${s.patient_name ? ` (${s.patient_name})` : ''}`,
        });
      }
    }
    timeline.push({
      type: 'Stock Acknowledged',
      timestamp: s.acknowledged_at,
      user_name: s.acknowledged_by || 'Staff',
      role: 'user',
      urn: s.urn,
      detail: `Acknowledged: ${s.medication}${s.acknowledge_comment ? ` — ${s.acknowledge_comment}` : ''}`,
    });
  });

  // Sort newest first
  timeline.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  // Apply text search if provided
  let filtered = timeline;
  if (search) {
    const q = search.toLowerCase();
    filtered = timeline.filter(
      (entry) =>
        (entry.urn || '').toLowerCase().includes(q) ||
        (entry.user_name || '').toLowerCase().includes(q) ||
        (entry.detail || '').toLowerCase().includes(q) ||
        (entry.type || '').toLowerCase().includes(q)
    );
  }

  return jsonResponse(filtered);
};

export const config = {
  path: '/api/audit-log',
};
