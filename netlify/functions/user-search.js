import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);

  const url = new URL(req.url);
  const user = url.searchParams.get('user');
  if (!user) return errorResponse('user parameter required', 400);

  // Run all queries in parallel
  const [
    claimsCreated,
    claimsResolved,
    statusUpdates,
    transactionsCreated,
    txUpdates,
    stocksCreated,
    stocksAcknowledged,
    cancelledCreated,
    earlyRefillsCreated,
    earlyRefillsCompleted,
    branchMedsCreated,
    branchMedsDone,
  ] = await Promise.all([
    supabase.from('claims').select('id,urn,patient_name,created_at,resolved').eq('created_by', user),
    supabase.from('claim_events').select('id,urn,created_at').eq('event_type', 'resolved').eq('user_name', user),
    supabase.from('claim_status_log').select('id,claim_id,status_text,created_at').eq('user_name', user),
    supabase.from('transactions').select('id,urn,first_name,created_at').eq('created_by', user),
    supabase.from('transaction_updates').select('id,transaction_id,update_text,created_at').eq('user_name', user),
    supabase.from('pending_stocks').select('id,urn,patient_name,medication,created_at').eq('created_by', user),
    supabase.from('pending_stocks').select('id,urn,patient_name,medication,acknowledged_at').eq('acknowledged_by', user),
    supabase.from('cancelled_deliveries').select('id,urn,patient_name,created_at').eq('created_by', user),
    supabase.from('early_refills').select('id,urn,patient_name,submission_date,created_at').eq('created_by', user),
    supabase.from('early_refills').select('id,urn,patient_name,completed_at').eq('completed_by', user),
    supabase.from('branch_medications').select('id,urn,patient_name,medications,created_at').eq('created_by', user),
    supabase.from('branch_medications').select('id,urn,patient_name,done_at,done_comment').eq('done_by', user),
  ]);

  const summary = {
    claims_created: (claimsCreated.data || []).length,
    claims_resolved: (claimsResolved.data || []).length,
    status_updates: (statusUpdates.data || []).length,
    transactions_created: (transactionsCreated.data || []).length,
    tx_updates: (txUpdates.data || []).length,
    stocks_created: (stocksCreated.data || []).length,
    stocks_acknowledged: (stocksAcknowledged.data || []).length,
    cancelled_deliveries_logged: (cancelledCreated.data || []).length,
    refills_created: (earlyRefillsCreated.data || []).length,
    refills_completed: (earlyRefillsCompleted.data || []).length,
    branch_meds_created: (branchMedsCreated.data || []).length,
    branch_meds_completed: (branchMedsDone.data || []).length,
  };

  const results = [];

  (claimsCreated.data || []).forEach((r) => results.push({
    panel: 'Pending Claims', tab: r.resolved ? 'resolved' : 'pending',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    detail: 'Claim created', date: r.created_at,
  }));

  (claimsResolved.data || []).forEach((r) => results.push({
    panel: 'Resolved', tab: 'resolved',
    type: 'resolved', urn: r.urn, patient: '',
    detail: 'Claim resolved', date: r.created_at,
  }));

  (statusUpdates.data || []).forEach((r) => results.push({
    panel: 'Status Update', tab: 'pending',
    type: 'updated', urn: '', patient: '',
    detail: `"${r.status_text}"`, date: r.created_at,
  }));

  (transactionsCreated.data || []).forEach((r) => results.push({
    panel: 'Transactions', tab: 'transactions',
    type: 'created', urn: r.urn, patient: r.first_name || '',
    detail: 'Transaction created', date: r.created_at,
  }));

  (txUpdates.data || []).forEach((r) => results.push({
    panel: 'Transaction Update', tab: 'transactions',
    type: 'updated', urn: '', patient: '',
    detail: `"${r.update_text}"`, date: r.created_at,
  }));

  (stocksCreated.data || []).forEach((r) => results.push({
    panel: 'Pending Stocks', tab: 'pending-stocks',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    detail: `Logged: ${r.medication}`, date: r.created_at,
  }));

  (stocksAcknowledged.data || []).forEach((r) => results.push({
    panel: 'Pending Stocks', tab: 'pending-stocks',
    type: 'acknowledged', urn: r.urn, patient: r.patient_name || '',
    detail: 'Stock acknowledged', date: r.acknowledged_at,
  }));

  (cancelledCreated.data || []).forEach((r) => results.push({
    panel: 'Cancelled Deliveries', tab: 'cancelled-deliveries',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    detail: 'Delivery logged', date: r.created_at,
  }));

  (earlyRefillsCreated.data || []).forEach((r) => results.push({
    panel: 'Early Refills', tab: 'early-refills',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    detail: `Submission: ${r.submission_date}`, date: r.created_at,
  }));

  (earlyRefillsCompleted.data || []).forEach((r) => results.push({
    panel: 'Early Refills', tab: 'early-refills',
    type: 'completed', urn: r.urn, patient: r.patient_name || '',
    detail: 'Refill completed', date: r.completed_at,
  }));

  (branchMedsCreated.data || []).forEach((r) => results.push({
    panel: 'Branch Transfers', tab: 'branch-medications',
    type: 'created', urn: r.urn, patient: r.patient_name || '',
    detail: r.medications, date: r.created_at,
  }));

  (branchMedsDone.data || []).forEach((r) => results.push({
    panel: 'Branch Transfers', tab: 'branch-medications',
    type: 'completed', urn: r.urn, patient: r.patient_name || '',
    detail: r.done_comment || 'Marked done', date: r.done_at,
  }));

  // Sort newest first
  results.sort((a, b) => new Date(b.date) - new Date(a.date));

  return jsonResponse({ user, summary, results });
};

export const config = {
  path: '/api/user-search',
};
