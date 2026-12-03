import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { getScope } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);

  const url = new URL(req.url);
  const urnQuery = url.searchParams.get('urn');
  const user = url.searchParams.get('user');

  const { chainId, branchId } = getScope(req, auth);

  const applyScope = (q) => {
    let scoped = q.eq('chain_id', chainId);
    if (branchId) scoped = scoped.eq('branch_id', branchId);
    return scoped;
  };

  // Fast single-function URN / Order ID lookup across active and archived registers
  if (urnQuery) {
    const cleanedQuery = urnQuery.replace(/\s+/g, '');
    if (!cleanedQuery) return jsonResponse({ results: [] });
    const [
      { data: claims },
      { data: transactions },
      { data: cancelledDeliveries },
      { data: claimedDeliveries },
      { data: pendingStocks },
      { data: archivedStocks },
      { data: earlyRefills },
      { data: archivedRefills },
      { data: branchMeds },
      { data: archivedBranchMeds },
    ] = await Promise.all([
      applyScope(
        supabase
          .from('claims')
          .select('id, urn, patient_name, updated_at, created_by, resolved, is_high_cost, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('updated_at', { ascending: false })
          .limit(30)
      ),
      applyScope(
        supabase
          .from('transactions')
          .select('id, urn, first_name, is_closed, closed_at, closed_by, created_at, created_by, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('created_at', { ascending: false })
          .limit(20)
      ),
      applyScope(
        supabase
          .from('cancelled_deliveries')
          .select('id, urn, order_number, patient_name, total_amount, cancellation_reason, notes, delivery_date, created_at, created_by, branches(name)')
          .or(`urn.ilike.%${cleanedQuery}%,order_number.ilike.%${cleanedQuery}%`)
          .order('created_at', { ascending: false })
          .limit(20)
      ),
      applyScope(
        supabase
          .from('claimed_deliveries')
          .select('*, branches(name)')
          .or(`urn.ilike.%${cleanedQuery}%,order_number.ilike.%${cleanedQuery}%`)
          .order('claimed_at', { ascending: false })
          .limit(15)
      ),
      applyScope(
        supabase
          .from('pending_stocks')
          .select('id, urn, patient_name, medication, status, created_at, created_by, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('created_at', { ascending: false })
          .limit(15)
      ),
      applyScope(
        supabase
          .from('pending_stocks_archive')
          .select('id, urn, patient_name, medication, acknowledged_at, acknowledged_by, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('acknowledged_at', { ascending: false })
          .limit(15)
      ),
      applyScope(
        supabase
          .from('early_refills')
          .select('id, urn, patient_name, submission_date, created_at, created_by, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('created_at', { ascending: false })
          .limit(15)
      ),
      applyScope(
        supabase
          .from('early_refills_archive')
          .select('id, urn, patient_name, submission_date, completed_at, completed_by, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('completed_at', { ascending: false })
          .limit(15)
      ),
      applyScope(
        supabase
          .from('branch_medications')
          .select('id, urn, patient_name, medications, created_at, created_by, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('created_at', { ascending: false })
          .limit(15)
      ),
      applyScope(
        supabase
          .from('branch_medications_archive')
          .select('id, urn, patient_name, medications, done_at, done_by, branches(name)')
          .ilike('urn', `%${cleanedQuery}%`)
          .order('done_at', { ascending: false })
          .limit(15)
      ),
    ]);

    const results = [];
    const staleCutoff = Date.now() - 48 * 60 * 60 * 1000;

    (claims || []).forEach((c) => {
      if (c.resolved) {
        results.push({
          tab: 'resolved',
          indicator: 'bg-emerald-500',
          label: 'Resolved',
          urn: c.urn,
          branch_name: c.branches?.name || '',
          patient: c.patient_name,
          is_high_cost: c.is_high_cost,
          updated_at: c.updated_at,
          created_by: c.created_by,
        });
      } else {
        const isStale = new Date(c.updated_at).getTime() < staleCutoff;
        results.push({
          tab: isStale ? 'not-actioned' : 'pending',
          indicator: isStale ? 'bg-rose-500' : 'bg-amber-500',
          label: isStale ? 'Not Actioned' : 'Pending',
          urn: c.urn,
          branch_name: c.branches?.name || '',
          patient: c.patient_name,
          is_high_cost: c.is_high_cost,
          updated_at: c.updated_at,
          created_by: c.created_by,
        });
      }
    });

    (transactions || []).forEach((t) => {
      results.push({
        tab: 'transactions',
        is_archive: Boolean(t.is_closed),
        indicator: t.is_closed ? 'bg-slate-400' : 'bg-teal-500',
        label: t.is_closed ? 'Archived Transaction' : 'Transaction',
        urn: t.urn,
        branch_name: t.branches?.name || '',
        first_name: t.first_name,
        created_at: t.is_closed ? (t.closed_at || t.created_at) : t.created_at,
        created_by: t.is_closed ? (t.closed_by || t.created_by) : t.created_by,
      });
    });

    (cancelledDeliveries || []).forEach((d) => {
      results.push({
        tab: 'cancelled-deliveries',
        indicator: 'bg-orange-500',
        label: 'Cancelled Delivery',
        urn: d.urn,
        order_number: d.order_number || '',
        branch_name: d.branches?.name || '',
        patient: d.patient_name || '',
        total_amount: d.total_amount,
        cancellation_reason: d.cancellation_reason || d.notes || '',
        updated_at: d.created_at,
        created_at: d.created_at,
        created_by: d.created_by || 'Staff',
      });
    });

    (claimedDeliveries || []).forEach((d) => {
      results.push({
        tab: 'cancelled-deliveries',
        is_archive: true,
        indicator: 'bg-emerald-500',
        label: 'Claimed Delivery (Archive)',
        urn: d.urn,
        order_number: d.order_number || '',
        branch_name: d.branches?.name || '',
        patient: d.patient_name || '',
        total_amount: d.total_amount,
        cancellation_reason: d.claim_comment || d.cancellation_reason || '',
        updated_at: d.claimed_at,
        created_at: d.claimed_at,
        created_by: d.claimed_by || 'Staff',
      });
    });

    (pendingStocks || []).forEach((s) => {
      results.push({
        tab: 'pending-stocks',
        indicator: s.status === 'available' ? 'bg-teal-500' : 'bg-sky-500',
        label: 'Pending Stock',
        urn: s.urn,
        branch_name: s.branches?.name || '',
        patient: s.patient_name || '',
        detail_text: s.medication || '',
        updated_at: s.created_at,
        created_by: s.created_by || 'Staff',
      });
    });

    (archivedStocks || []).forEach((s) => {
      results.push({
        tab: 'pending-stocks',
        is_archive: true,
        indicator: 'bg-emerald-500',
        label: 'Stock (Archive)',
        urn: s.urn,
        branch_name: s.branches?.name || '',
        patient: s.patient_name || '',
        detail_text: s.medication || '',
        updated_at: s.acknowledged_at,
        created_by: s.acknowledged_by || 'Staff',
      });
    });

    (earlyRefills || []).forEach((r) => {
      results.push({
        tab: 'early-refills',
        indicator: 'bg-violet-500',
        label: 'Early Refill',
        urn: r.urn,
        branch_name: r.branches?.name || '',
        patient: r.patient_name || '',
        detail_text: `Due ${r.submission_date}`,
        updated_at: r.created_at,
        created_by: r.created_by || 'Staff',
      });
    });

    (archivedRefills || []).forEach((r) => {
      results.push({
        tab: 'early-refills',
        is_archive: true,
        indicator: 'bg-emerald-500',
        label: 'Early Refill (Archive)',
        urn: r.urn,
        branch_name: r.branches?.name || '',
        patient: r.patient_name || '',
        detail_text: `Submitted ${r.submission_date}`,
        updated_at: r.completed_at,
        created_by: r.completed_by || 'Staff',
      });
    });

    (branchMeds || []).forEach((m) => {
      results.push({
        tab: 'branch-medications',
        indicator: 'bg-indigo-500',
        label: 'Branch Transfer',
        urn: m.urn,
        branch_name: m.branches?.name || '',
        patient: m.patient_name || '',
        detail_text: m.medications || '',
        updated_at: m.created_at,
        created_by: m.created_by || 'Staff',
      });
    });

    (archivedBranchMeds || []).forEach((m) => {
      results.push({
        tab: 'branch-medications',
        is_archive: true,
        indicator: 'bg-emerald-500',
        label: 'Transfer (Archive)',
        urn: m.urn,
        branch_name: m.branches?.name || '',
        patient: m.patient_name || '',
        detail_text: m.medications || '',
        updated_at: m.done_at,
        created_by: m.done_by || 'Staff',
      });
    });

    return jsonResponse({ results });
  }

  if (!user) return errorResponse('user or urn parameter required', 400);

  const [
    claimsCreated,
    claimsResolved,
    statusUpdates,
    transactionsCreated,
    stocksCreated,
    stocksAcknowledged,
    stocksArchivedCreated,
    stocksArchivedAck,
    cancelledCreated,
    claimedDeliveriesLogged,
    claimedDeliveriesClaimed,
    earlyRefillsCreated,
    earlyRefillsCompleted,
    earlyRefillsArchivedCreated,
    earlyRefillsArchivedDone,
    branchMedsCreated,
    branchMedsDone,
    branchMedsArchivedCreated,
    branchMedsArchivedDone,
  ] = await Promise.all([
    applyScope(supabase.from('claims').select('id,urn,patient_name,created_at,resolved,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('claim_events').select('id,urn,created_at,branches(name)').eq('event_type', 'resolved').eq('user_name', user)),
    applyScope(supabase.from('claim_status_log').select('id,claim_id,status_text,created_at,branches(name)').eq('user_name', user)),
    applyScope(supabase.from('transactions').select('id,urn,first_name,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('pending_stocks').select('id,urn,patient_name,medication,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('pending_stocks').select('id,urn,patient_name,medication,acknowledged_at,branches(name)').eq('acknowledged_by', user)),
    applyScope(supabase.from('pending_stocks_archive').select('id,urn,patient_name,medication,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('pending_stocks_archive').select('id,urn,patient_name,medication,acknowledged_at,branches(name)').eq('acknowledged_by', user)),
    applyScope(supabase.from('cancelled_deliveries').select('id,urn,order_number,patient_name,cancellation_reason,notes,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('claimed_deliveries').select('*, branches(name)').eq('created_by', user)),
    applyScope(supabase.from('claimed_deliveries').select('*, branches(name)').eq('claimed_by', user)),
    applyScope(supabase.from('early_refills').select('id,urn,patient_name,submission_date,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('early_refills').select('id,urn,patient_name,completed_at,branches(name)').eq('completed_by', user)),
    applyScope(supabase.from('early_refills_archive').select('id,urn,patient_name,submission_date,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('early_refills_archive').select('id,urn,patient_name,completed_at,branches(name)').eq('completed_by', user)),
    applyScope(supabase.from('branch_medications').select('id,urn,patient_name,medications,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('branch_medications').select('id,urn,patient_name,done_at,done_comment,branches(name)').eq('done_by', user)),
    applyScope(supabase.from('branch_medications_archive').select('id,urn,patient_name,medications,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('branch_medications_archive').select('id,urn,patient_name,done_at,done_comment,branches(name)').eq('done_by', user)),
  ]);

  const summary = {
    claims_created: (claimsCreated.data || []).length,
    claims_resolved: (claimsResolved.data || []).length,
    status_updates: (statusUpdates.data || []).length,
    transactions_created: (transactionsCreated.data || []).length,
  };

  const results = [];

  (claimsCreated.data || []).forEach((r) => results.push({
    panel: 'Pending Claims', tab: r.resolved ? 'resolved' : 'pending',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: 'Claim created', date: r.created_at,
  }));

  (claimsResolved.data || []).forEach((r) => results.push({
    panel: 'Resolved', tab: 'resolved',
    type: 'resolved', urn: r.urn, patient: '',
    branch_name: r.branches?.name || '',
    detail: 'Claim resolved', date: r.created_at,
  }));

  (statusUpdates.data || []).forEach((r) => results.push({
    panel: 'Status Update', tab: 'pending',
    type: 'updated', urn: '', patient: '',
    branch_name: r.branches?.name || '',
    detail: `"${r.status_text}"`, date: r.created_at,
  }));

  (transactionsCreated.data || []).forEach((r) => results.push({
    panel: 'Transactions', tab: 'transactions',
    type: 'created', urn: r.urn, patient: r.first_name || '',
    branch_name: r.branches?.name || '',
    detail: 'Transaction created', date: r.created_at,
  }));

  [...(stocksArchivedCreated.data || [])].forEach((r) => results.push({
    panel: 'Pending Stocks', tab: 'pending-stocks', is_archive: true,
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: `Logged: ${r.medication}`, date: r.created_at,
  }));

  (stocksCreated.data || []).forEach((r) => results.push({
    panel: 'Pending Stocks', tab: 'pending-stocks',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: `Logged: ${r.medication}`, date: r.created_at,
  }));

  (stocksAcknowledged.data || []).forEach((r) => results.push({
    panel: 'Pending Stocks', tab: 'pending-stocks',
    type: 'acknowledged', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: 'Stock acknowledged', date: r.acknowledged_at,
  }));

  (stocksArchivedAck.data || []).forEach((r) => results.push({
    panel: 'Pending Stocks', tab: 'pending-stocks', is_archive: true,
    type: 'acknowledged', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: 'Stock acknowledged', date: r.acknowledged_at,
  }));

  (cancelledCreated.data || []).forEach((r) => results.push({
    panel: 'Cancelled Deliveries', tab: 'cancelled-deliveries',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: `${r.order_number ? `Order #${r.order_number}` : 'Delivery logged'}${r.cancellation_reason || r.notes ? ` — ${r.cancellation_reason || r.notes}` : ''}`,
    date: r.created_at,
  }));

  (claimedDeliveriesLogged.data || []).forEach((r) => results.push({
    panel: 'Cancelled Deliveries', tab: 'cancelled-deliveries', is_archive: true,
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: `${r.order_number ? `Order #${r.order_number}` : 'Delivery logged'}${r.cancellation_reason || r.notes ? ` — ${r.cancellation_reason || r.notes}` : ''}`,
    date: r.created_at || r.claimed_at,
  }));

  (claimedDeliveriesClaimed.data || []).forEach((r) => results.push({
    panel: 'Cancelled Deliveries', tab: 'cancelled-deliveries', is_archive: true,
    type: 'claimed', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: `${r.order_number ? `Order #${r.order_number} claimed` : 'Delivery claimed'}${r.claim_comment ? ` — ${r.claim_comment}` : ''}`,
    date: r.claimed_at,
  }));

  (earlyRefillsCreated.data || []).forEach((r) => results.push({
    panel: 'Early Refills', tab: 'early-refills',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: `Submission: ${r.submission_date}`, date: r.created_at,
  }));

  (earlyRefillsArchivedCreated.data || []).forEach((r) => results.push({
    panel: 'Early Refills', tab: 'early-refills', is_archive: true,
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: `Submission: ${r.submission_date}`, date: r.created_at,
  }));

  (earlyRefillsCompleted.data || []).forEach((r) => results.push({
    panel: 'Early Refills', tab: 'early-refills',
    type: 'completed', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: 'Refill completed', date: r.completed_at,
  }));

  (earlyRefillsArchivedDone.data || []).forEach((r) => results.push({
    panel: 'Early Refills', tab: 'early-refills', is_archive: true,
    type: 'completed', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: 'Refill completed', date: r.completed_at,
  }));

  (branchMedsCreated.data || []).forEach((r) => results.push({
    panel: 'Branch Transfers', tab: 'branch-medications',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: r.medications, date: r.created_at,
  }));

  (branchMedsArchivedCreated.data || []).forEach((r) => results.push({
    panel: 'Branch Transfers', tab: 'branch-medications', is_archive: true,
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: r.medications, date: r.created_at,
  }));

  (branchMedsDone.data || []).forEach((r) => results.push({
    panel: 'Branch Transfers', tab: 'branch-medications',
    type: 'completed', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: r.done_comment || 'Marked done', date: r.done_at,
  }));

  (branchMedsArchivedDone.data || []).forEach((r) => results.push({
    panel: 'Branch Transfers', tab: 'branch-medications', is_archive: true,
    type: 'completed', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: r.done_comment || 'Marked done', date: r.done_at,
  }));

  results.sort((a, b) => new Date(b.date) - new Date(a.date));

  return jsonResponse({ user, summary, results });
};

export const config = {
  path: '/api/user-search',
};
