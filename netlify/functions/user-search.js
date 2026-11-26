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

  // Fast single-function URN lookup across claims & transactions
  if (urnQuery) {
    const [{ data: claims }, { data: transactions }] = await Promise.all([
      applyScope(
        supabase
          .from('claims')
          .select('id, urn, patient_name, updated_at, created_by, resolved, is_high_cost, branches(name)')
          .ilike('urn', `%${urnQuery}%`)
          .order('updated_at', { ascending: false })
          .limit(30)
      ),
      applyScope(
        supabase
          .from('transactions')
          .select('id, urn, first_name, created_at, created_by, branches(name)')
          .ilike('urn', `%${urnQuery}%`)
          .order('created_at', { ascending: false })
          .limit(20)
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
        indicator: 'bg-teal-500',
        label: 'Transaction',
        urn: t.urn,
        branch_name: t.branches?.name || '',
        first_name: t.first_name,
        created_at: t.created_at,
        created_by: t.created_by,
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
    cancelledCreated,
    earlyRefillsCreated,
    earlyRefillsCompleted,
    branchMedsCreated,
    branchMedsDone,
  ] = await Promise.all([
    applyScope(supabase.from('claims').select('id,urn,patient_name,created_at,resolved,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('claim_events').select('id,urn,created_at,branches(name)').eq('event_type', 'resolved').eq('user_name', user)),
    applyScope(supabase.from('claim_status_log').select('id,claim_id,status_text,created_at,branches(name)').eq('user_name', user)),
    applyScope(supabase.from('transactions').select('id,urn,first_name,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('pending_stocks').select('id,urn,patient_name,medication,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('pending_stocks').select('id,urn,patient_name,medication,acknowledged_at,branches(name)').eq('acknowledged_by', user)),
    applyScope(supabase.from('cancelled_deliveries').select('id,urn,patient_name,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('early_refills').select('id,urn,patient_name,submission_date,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('early_refills').select('id,urn,patient_name,completed_at,branches(name)').eq('completed_by', user)),
    applyScope(supabase.from('branch_medications').select('id,urn,patient_name,medications,created_at,branches(name)').eq('created_by', user)),
    applyScope(supabase.from('branch_medications').select('id,urn,patient_name,done_at,done_comment,branches(name)').eq('done_by', user)),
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

  (cancelledCreated.data || []).forEach((r) => results.push({
    panel: 'Cancelled Deliveries', tab: 'cancelled-deliveries',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    branch_name: r.branches?.name || '',
    detail: 'Delivery logged', date: r.created_at,
  }));

  (earlyRefillsCreated.data || []).forEach((r) => results.push({
    panel: 'Early Refills', tab: 'early-refills',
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

  (branchMedsCreated.data || []).forEach((r) => results.push({
    panel: 'Branch Transfers', tab: 'branch-medications',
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

  results.sort((a, b) => new Date(b.date) - new Date(a.date));

  return jsonResponse({ user, summary, results });
};

export const config = {
  path: '/api/user-search',
};
