import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);

  const url = new URL(req.url);
  const urn = url.searchParams.get('urn');
  const filter = url.searchParams.get('filter') || 'all'; // 'all' | 'claims' | 'transactions'
  const chainId = auth.chain_id;

  if (!urn) return errorResponse('urn parameter required', 400);

  const timeline = [];

  if (filter === 'all' || filter === 'claims') {
    // Fetch status logs for this URN
    const { data: statusLogs } = await supabase
      .from('claim_status_log')
      .select('*')
      .eq('chain_id', chainId)
      .eq('urn', urn)
      .order('created_at', { ascending: false });

    (statusLogs || []).forEach((log) => {
      timeline.push({
        type: 'status',
        id: `status-${log.id}`,
        claim_id: log.claim_id,
        urn: log.urn,
        content: log.status_text,
        user_name: log.user_name,
        role: log.role,
        created_at: log.created_at,
      });
    });

    // Fetch events for this URN
    const { data: events } = await supabase
      .from('claim_events')
      .select('*')
      .eq('chain_id', chainId)
      .eq('urn', urn)
      .order('created_at', { ascending: false });

    (events || []).forEach((evt) => {
      timeline.push({
        type: 'event',
        id: `event-${evt.id}`,
        claim_id: evt.claim_id,
        urn: evt.urn,
        event_type: evt.event_type,
        content: evt.detail,
        user_name: evt.user_name,
        role: evt.role,
        created_at: evt.created_at,
      });
    });
  }

  if (filter === 'all' || filter === 'transactions') {
    // Fetch transactions for this URN
    const { data: transactions } = await supabase
      .from('transactions')
      .select('*')
      .eq('chain_id', chainId)
      .eq('urn', urn)
      .order('created_at', { ascending: false });

    (transactions || []).forEach((tx) => {
      timeline.push({
        type: 'transaction',
        id: `tx-${tx.id}`,
        urn: tx.urn,
        content: tx.description,
        first_name: tx.first_name,
        user_name: tx.created_by,
        created_at: tx.created_at,
      });
    });
  }

  // Sort all entries newest first
  timeline.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  // Fetch claim context (entry_date, created_by for each claim row)
  const claimIds = [...new Set(timeline.filter((t) => t.claim_id).map((t) => t.claim_id))];
  let claimContextMap = {};
  if (claimIds.length > 0) {
    const { data: claims } = await supabase
      .from('claims')
      .select('id, entry_date, created_by, resolved')
      .in('id', claimIds);
    (claims || []).forEach((c) => {
      claimContextMap[c.id] = c;
    });
  }

  return jsonResponse({ timeline, claim_context: claimContextMap });
};

export const config = {
  path: '/api/history',
};
