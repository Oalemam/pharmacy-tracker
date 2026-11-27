import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { getScope, checkStaffBranchPermission, validateUrn } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);
  const { chainId, branchId } = getScope(req, auth);

  // GET /api/cancelled-deliveries
  if (req.method === 'GET') {
    if (url.searchParams.get('archive') === 'true') {
      let aq = supabase.from('claimed_deliveries').select('*, branches(name)').eq('chain_id', chainId);
      if (branchId) aq = aq.eq('branch_id', branchId);
      const { data, error } = await aq.order('claimed_at', { ascending: false });
      if (error) return errorResponse(error.message, 500);
      return jsonResponse((data || []).map((r) => ({ ...r, branch_name: r.branches?.name || '' })));
    }

    let q = supabase.from('cancelled_deliveries').select('*, branches(name)').eq('chain_id', chainId);
    if (branchId) q = q.eq('branch_id', branchId);
    const { data, error } = await q.order('created_at', { ascending: false });

    if (error) return errorResponse(error.message, 500);
    return jsonResponse((data || []).map((r) => ({ ...r, branch_name: r.branches?.name || '' })));
  }

  // POST /api/cancelled-deliveries
  if (req.method === 'POST') {
    const body = await req.json();
    const { urn, patient_name, delivery_date, notes, created_by, branch_id: bodyBranchId } = body;
    const targetBranchId = bodyBranchId ? Number(bodyBranchId) : branchId;

    if (!urn || !delivery_date) {
      return errorResponse('urn and delivery_date are required', 400);
    }
    if (!targetBranchId) return errorResponse('Please select a branch first', 400);
    const urnCheck = await validateUrn(chainId, urn);
    if (!urnCheck.valid) return errorResponse(urnCheck.error, 400);

    if (created_by) {
      const perm = await checkStaffBranchPermission(chainId, created_by, targetBranchId);
      if (!perm.allowed) return errorResponse(perm.error, 403);
    }

    const { data, error } = await supabase
      .from('cancelled_deliveries')
      .insert({
        chain_id: chainId,
        branch_id: targetBranchId,
        urn,
        patient_name: patient_name || '',
        delivery_date,
        notes: notes || '',
        created_by: created_by || '',
      })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  // PATCH /api/cancelled-deliveries?id=X&action=claim
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    const action = url.searchParams.get('action');
    if (!id) return errorResponse('id parameter required', 400);

    if (action === 'claim') {
      const body = await req.json();
      const { claimed_by } = body;
      if (!claimed_by) return errorResponse('claimed_by is required', 400);

      const { data: row, error: fetchErr } = await supabase
        .from('cancelled_deliveries')
        .select('*')
        .eq('id', id)
        .eq('chain_id', chainId)
        .single();
      if (fetchErr || !row) return errorResponse('Record not found', 404);

      const perm = await checkStaffBranchPermission(chainId, claimed_by, row.branch_id);
      if (!perm.allowed) return errorResponse(perm.error, 403);

      const { error: archiveErr } = await supabase.from('claimed_deliveries').insert({
        chain_id: chainId,
        branch_id: row.branch_id,
        original_id: row.id,
        urn: row.urn,
        patient_name: row.patient_name,
        delivery_date: row.delivery_date,
        claimed_by,
        claimed_at: new Date().toISOString(),
      });
      if (archiveErr) return errorResponse(archiveErr.message, 500);

      const { error: delErr } = await supabase.from('cancelled_deliveries').delete().eq('id', id).eq('chain_id', chainId);
      if (delErr) return errorResponse(delErr.message, 500);

      return jsonResponse({ success: true, claimed: true });
    }

    return errorResponse('Unknown action', 400);
  }

  // DELETE /api/cancelled-deliveries?id=X (admin only)
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);
    const { error } = await supabase.from('cancelled_deliveries').delete().eq('id', id).eq('chain_id', chainId);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/cancelled-deliveries',
};
