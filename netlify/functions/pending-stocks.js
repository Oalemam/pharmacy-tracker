import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { getScope, checkStaffBranchPermission, validateUrn } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

/**
 * Inserts rows into `pending_stocks_archive`, preserving `flagged_by` and
 * `flagged_available_at` when those columns exist and falling back gracefully
 * if the migration has not yet been applied.
 */
async function insertPendingStocksArchive(rows) {
  const withFlagFields = rows.map((r) => ({
    ...r,
    flagged_by: r.flagged_by || null,
    flagged_available_at: r.flagged_available_at || null,
  }));
  const { error } = await supabase.from('pending_stocks_archive').insert(withFlagFields);
  if (!error) return null;

  const msg = String(error.message || '');
  if (error.code === 'PGRST204' || msg.includes('flagged_by') || msg.includes('flagged_available_at')) {
    const withoutFlagFields = rows.map(({ flagged_by: _fb, flagged_available_at: _fa, ...rest }) => rest);
    const { error: fallbackErr } = await supabase.from('pending_stocks_archive').insert(withoutFlagFields);
    return fallbackErr || null;
  }
  return error;
}

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);
  const { chainId, branchId } = getScope(req, auth);

  // GET /api/pending-stocks
  if (req.method === 'GET') {
    if (url.searchParams.get('archive') === 'true') {
      let aq = supabase.from('pending_stocks_archive').select('*, branches(name)').eq('chain_id', chainId);
      if (branchId) aq = aq.eq('branch_id', branchId);
      const { data, error } = await aq.order('archived_at', { ascending: false });
      if (error) return errorResponse(error.message, 500);
      return jsonResponse((data || []).map((r) => ({ ...r, branch_name: r.branches?.name || '' })));
    }

    let q = supabase
      .from('pending_stocks')
      .select('*, branches(name)')
      .eq('chain_id', chainId)
      .in('status', ['pending', 'available']);
    if (branchId) q = q.eq('branch_id', branchId);

    const { data, error } = await q
      .order('flagged_available_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });

    if (error) return errorResponse(error.message, 500);

    const rows = (data || []).map((r) => ({ ...r, branch_name: r.branches?.name || '' }));
    const sorted = [
      ...rows.filter((r) => r.status === 'available'),
      ...rows.filter((r) => r.status === 'pending'),
    ];

    return jsonResponse(sorted);
  }

  // POST /api/pending-stocks
  if (req.method === 'POST') {
    const body = await req.json();
    const { urn, patient_name, medication, created_by, branch_id: bodyBranchId } = body;
    const targetBranchId = bodyBranchId ? Number(bodyBranchId) : branchId;

    if (!urn || !medication || !created_by) {
      return errorResponse('urn, medication, and created_by are required', 400);
    }
    if (!targetBranchId) return errorResponse('Please select a branch first', 400);
    const urnCheck = await validateUrn(chainId, urn);
    if (!urnCheck.valid) return errorResponse(urnCheck.error, 400);

    const perm = await checkStaffBranchPermission(chainId, created_by, targetBranchId);
    if (!perm.allowed) return errorResponse(perm.error, 403);

    const { data, error } = await supabase
      .from('pending_stocks')
      .insert({ chain_id: chainId, branch_id: targetBranchId, urn, patient_name: patient_name || '', medication, created_by })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  // PATCH /api/pending-stocks?id=X&action=flag_available|flag_unavailable|acknowledge
  // or PATCH /api/pending-stocks?action=bulk_archive|bulk_status
  if (req.method === 'PATCH') {
    const action = url.searchParams.get('action');

    if (action === 'bulk_archive') {
      const body = await req.json();
      const { ids, acknowledged_by, acknowledge_comment } = body;
      if (!Array.isArray(ids) || ids.length === 0 || !acknowledged_by) {
        return errorResponse('ids array and acknowledged_by are required', 400);
      }

      const { data: records, error: fetchErr } = await supabase
        .from('pending_stocks')
        .select('*')
        .in('id', ids)
        .eq('chain_id', chainId);

      if (fetchErr) return errorResponse(fetchErr.message, 500);

      const archiveRows = (records || []).map((r) => ({
        chain_id: chainId,
        branch_id: r.branch_id,
        original_id: r.id,
        urn: r.urn,
        patient_name: r.patient_name,
        medication: r.medication,
        flagged_by: r.flagged_by,
        flagged_available_at: r.flagged_available_at,
        acknowledged_by,
        acknowledge_comment: acknowledge_comment || '',
        acknowledged_at: new Date().toISOString(),
        created_by: r.created_by,
        created_at: r.created_at,
      }));

      if (archiveRows.length > 0) {
        const insErr = await insertPendingStocksArchive(archiveRows);
        if (insErr) return errorResponse(insErr.message, 500);

        const recordIds = records.map((r) => r.id);
        await supabase.from('pending_stocks').delete().in('id', recordIds).eq('chain_id', chainId);
      }

      return jsonResponse({ success: true, count: archiveRows.length });
    }

    if (action === 'bulk_status') {
      const body = await req.json();
      const { ids, status, user_name } = body;
      if (!Array.isArray(ids) || ids.length === 0 || !status) {
        return errorResponse('ids array and status are required', 400);
      }

      const updates = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (status === 'available') {
        updates.flagged_available_at = new Date().toISOString();
        updates.flagged_by = user_name || 'Staff';
      } else {
        updates.flagged_available_at = null;
        updates.flagged_by = user_name || 'Staff';
      }

      const { data, error } = await supabase
        .from('pending_stocks')
        .update(updates)
        .in('id', ids)
        .eq('chain_id', chainId)
        .select();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data);
    }

    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const { data: existing } = await supabase
      .from('pending_stocks')
      .select('*')
      .eq('id', id)
      .eq('chain_id', chainId)
      .single();
    if (!existing) return errorResponse('Record not found', 404);

    if (action === 'append_medication') {
      const body = await req.json().catch(() => ({}));
      const { medication, patient_name, updated_by } = body;
      if (!medication || !updated_by) {
        return errorResponse('medication and updated_by are required', 400);
      }

      const perm = await checkStaffBranchPermission(chainId, updated_by, existing.branch_id);
      if (!perm.allowed) return errorResponse(perm.error, 403);

      const appendedMed = existing.medication
        ? `${existing.medication}, ${medication.trim()}`
        : medication.trim();

      const updateFields = {
        medication: appendedMed,
        updated_at: new Date().toISOString(),
      };
      if (!existing.patient_name && patient_name?.trim()) {
        updateFields.patient_name = patient_name.trim();
      }

      const { data, error } = await supabase
        .from('pending_stocks')
        .update(updateFields)
        .eq('id', id)
        .eq('chain_id', chainId)
        .select()
        .single();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data);
    }

    if (action === 'flag_available') {
      const body = await req.json().catch(() => ({}));
      const { flagged_by } = body;
      if (!flagged_by) return errorResponse('flagged_by is required', 400);

      const perm = await checkStaffBranchPermission(chainId, flagged_by, existing.branch_id);
      if (!perm.allowed) return errorResponse(perm.error, 403);

      const { data, error } = await supabase
        .from('pending_stocks')
        .update({
          status: 'available',
          flagged_available_at: new Date().toISOString(),
          flagged_by,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('chain_id', chainId)
        .select()
        .single();
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data);
    }

    if (action === 'flag_unavailable') {
      const body = await req.json().catch(() => ({}));
      const { unflagged_by } = body;
      if (!unflagged_by) return errorResponse('unflagged_by is required', 400);

      const perm = await checkStaffBranchPermission(chainId, unflagged_by, existing.branch_id);
      if (!perm.allowed) return errorResponse(perm.error, 403);

      const { data, error } = await supabase
        .from('pending_stocks')
        .update({
          status: 'pending',
          flagged_available_at: null,
          flagged_by: unflagged_by,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('chain_id', chainId)
        .select()
        .single();
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data);
    }

    if (action === 'acknowledge') {
      const body = await req.json();
      const { acknowledged_by, acknowledge_comment } = body;
      if (!acknowledged_by) return errorResponse('acknowledged_by is required', 400);

      const perm = await checkStaffBranchPermission(chainId, acknowledged_by, existing.branch_id);
      if (!perm.allowed) return errorResponse(perm.error, 403);

      const archiveErr = await insertPendingStocksArchive([
        {
          chain_id: chainId,
          branch_id: existing.branch_id,
          original_id: existing.id,
          urn: existing.urn,
          patient_name: existing.patient_name,
          medication: existing.medication,
          flagged_by: existing.flagged_by,
          flagged_available_at: existing.flagged_available_at,
          acknowledged_by,
          acknowledge_comment: acknowledge_comment || '',
          acknowledged_at: new Date().toISOString(),
          created_by: existing.created_by,
          created_at: existing.created_at,
        },
      ]);
      if (archiveErr) return errorResponse(archiveErr.message, 500);

      const { error: delErr } = await supabase.from('pending_stocks').delete().eq('id', id).eq('chain_id', chainId);
      if (delErr) return errorResponse(delErr.message, 500);

      return jsonResponse({ success: true, archived: true });
    }

    return errorResponse('Unknown action', 400);
  }

  // DELETE /api/pending-stocks?id=X (admin only)
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);
    const { error } = await supabase.from('pending_stocks').delete().eq('id', id).eq('chain_id', chainId);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/pending-stocks',
};
