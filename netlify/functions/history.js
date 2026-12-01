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

  if (filter === 'all' || filter === 'deliveries') {
    const [{ data: activeDeliveries }, { data: claimedDeliveries }] = await Promise.all([
      supabase.from('cancelled_deliveries').select('*').eq('chain_id', chainId).eq('urn', urn),
      supabase.from('claimed_deliveries').select('*').eq('chain_id', chainId).eq('urn', urn),
    ]);

    const addDeliveryEvents = (row, isClaimed = false) => {
      const reason = row.cancellation_reason || row.notes || '';
      const orderPart = row.order_number ? `Order #${row.order_number}` : 'Cancelled Delivery';
      const amtPart = row.total_amount !== null && row.total_amount !== undefined ? ` (${row.total_amount})` : '';
      timeline.push({
        type: 'delivery',
        id: `delivery-log-${isClaimed ? 'c' : 'a'}-${row.id}`,
        urn: row.urn,
        content: `Cancelled Delivery: ${orderPart}${amtPart}${reason ? ` — ${reason}` : ''}`,
        user_name: row.created_by || 'Staff',
        created_at: row.created_at || row.delivery_date,
      });
      if (isClaimed && row.claimed_at) {
        const marker = '[Claim Comment] ';
        const noteFallback = !row.claim_comment && (row.notes || '').includes(marker)
          ? row.notes.slice(row.notes.indexOf(marker) + marker.length).trim()
          : '';
        const claimComment = row.claim_comment || noteFallback;
        const claimNote = claimComment ? ` — ${claimComment}` : '';
        timeline.push({
          type: 'delivery',
          id: `delivery-claimed-${row.id}`,
          urn: row.urn,
          content: `Delivery Claimed: ${orderPart}${claimNote}`,
          user_name: row.claimed_by || 'Staff',
          created_at: row.claimed_at,
        });
      }
    };

    (activeDeliveries || []).forEach((r) => addDeliveryEvents(r, false));
    (claimedDeliveries || []).forEach((r) => addDeliveryEvents(r, true));
  }

  if (filter === 'all') {
    const [
      { data: activeStocks },
      { data: archivedStocks },
      { data: activeRefills },
      { data: archivedRefills },
      { data: activeTransfers },
      { data: archivedTransfers },
    ] = await Promise.all([
      supabase.from('pending_stocks').select('*').eq('chain_id', chainId).eq('urn', urn),
      supabase.from('pending_stocks_archive').select('*').eq('chain_id', chainId).eq('urn', urn),
      supabase.from('early_refills').select('*').eq('chain_id', chainId).eq('urn', urn),
      supabase.from('early_refills_archive').select('*').eq('chain_id', chainId).eq('urn', urn),
      supabase.from('branch_medications').select('*').eq('chain_id', chainId).eq('urn', urn),
      supabase.from('branch_medications_archive').select('*').eq('chain_id', chainId).eq('urn', urn),
    ]);

    const addStockEvents = (row) => {
      timeline.push({
        type: 'stock',
        id: `stock-created-${row.id}`,
        urn: row.urn,
        content: `Pending Stock logged: ${row.medication}`,
        user_name: row.created_by,
        created_at: row.created_at,
      });
      if (row.flagged_available_at) {
        timeline.push({
          type: 'stock',
          id: `stock-avail-${row.id}`,
          urn: row.urn,
          content: `Marked Available: ${row.medication}`,
          user_name: row.flagged_by || 'Staff',
          created_at: row.flagged_available_at,
        });
      }
      if (row.acknowledged_at) {
        timeline.push({
          type: 'stock',
          id: `stock-ack-${row.id}`,
          urn: row.urn,
          content: `Acknowledged: ${row.medication}${row.acknowledge_comment ? ` — ${row.acknowledge_comment}` : ''}`,
          user_name: row.acknowledged_by || 'Staff',
          created_at: row.acknowledged_at,
        });
      }
    };

    const addRefillEvents = (row, isArchived) => {
      timeline.push({
        type: 'refill',
        id: `refill-log-${isArchived ? 'a' : 'c'}-${row.id}`,
        urn: row.urn,
        content: `Early Refill scheduled (${row.submission_date})${row.notes ? ` — ${row.notes}` : ''}`,
        user_name: row.created_by || 'Staff',
        created_at: row.created_at,
      });
      if (isArchived && row.completed_at) {
        timeline.push({
          type: 'refill',
          id: `refill-done-${row.id}`,
          urn: row.urn,
          content: `Early Refill completed${row.notes ? ` — ${row.notes}` : ''}`,
          user_name: row.completed_by || 'Staff',
          created_at: row.completed_at,
        });
      }
    };

    const addTransferEvents = (row, isArchived) => {
      timeline.push({
        type: 'transfer',
        id: `transfer-log-${isArchived ? 'a' : 'c'}-${row.id}`,
        urn: row.urn,
        content: `Branch Transfer logged: ${row.medications}`,
        user_name: row.created_by || 'Staff',
        created_at: row.created_at,
      });
      if (isArchived && row.done_at) {
        timeline.push({
          type: 'transfer',
          id: `transfer-done-${row.id}`,
          urn: row.urn,
          content: `Branch Transfer done: ${row.medications}${row.done_comment ? ` — ${row.done_comment}` : ''}`,
          user_name: row.done_by || 'Staff',
          created_at: row.done_at,
        });
      }
    };

    (activeStocks || []).forEach(addStockEvents);
    (archivedStocks || []).forEach(addStockEvents);
    (activeRefills || []).forEach((r) => addRefillEvents(r, false));
    (archivedRefills || []).forEach((r) => addRefillEvents(r, true));
    (activeTransfers || []).forEach((r) => addTransferEvents(r, false));
    (archivedTransfers || []).forEach((r) => addTransferEvents(r, true));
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
