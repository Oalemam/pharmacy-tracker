import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { getScope, checkStaffBranchPermission } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

function parseAmount(val) {
  if (val === '' || val === null || val === undefined) return { valid: false };
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return { valid: false };
  return { valid: true, value: Math.round(num * 100) / 100 };
}

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);
  const { chainId, branchId } = getScope(req, auth);

  // GET /api/cancelled-deliveries
  if (req.method === 'GET') {
    if (url.searchParams.get('existing_orders') === 'true') {
      const [{ data: active, error: actErr }, { data: claimed, error: clmErr }] = await Promise.all([
        supabase.from('cancelled_deliveries').select('order_number').eq('chain_id', chainId).neq('order_number', ''),
        supabase.from('claimed_deliveries').select('order_number').eq('chain_id', chainId).neq('order_number', ''),
      ]);
      if (actErr) return errorResponse(actErr.message, 500);
      if (clmErr) return errorResponse(clmErr.message, 500);
      return jsonResponse({
        active_orders: (active || []).map((r) => r.order_number).filter(Boolean),
        claimed_orders: (claimed || []).map((r) => r.order_number).filter(Boolean),
      });
    }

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

  // POST /api/cancelled-deliveries (single or ?action=batch)
  if (req.method === 'POST') {
    const action = url.searchParams.get('action');
    const body = await req.json();

    // Batch insert mode
    if (action === 'batch' || Array.isArray(body.entries)) {
      const { entries, created_by, branch_id: bodyBranchId } = body;
      const targetBranchId = bodyBranchId ? Number(bodyBranchId) : branchId;

      if (!targetBranchId) return errorResponse('Please select a branch first', 400);
      if (!created_by || !String(created_by).trim()) {
        return errorResponse('Your Name is required for batch registration', 400);
      }
      if (!Array.isArray(entries) || entries.length === 0) {
        return errorResponse('entries array is required and cannot be empty', 400);
      }

      const staffName = String(created_by).trim();
      const perm = await checkStaffBranchPermission(chainId, staffName, targetBranchId);
      if (!perm.allowed) return errorResponse(perm.error, 403);

      const seenOrders = new Set();
      const normalizedRows = [];

      for (let i = 0; i < entries.length; i += 1) {
        const item = entries[i] || {};
        const urn = String(item.urn || '').trim();
        const orderNumber = String(item.order_number || '').trim();
        const deliveryDate = String(item.delivery_date || '').trim();
        const patientName = String(item.patient_name || '').trim();
        const reason = String(item.cancellation_reason ?? item.notes ?? '').trim();
        const amt = parseAmount(item.total_amount);

        if (!urn) return errorResponse(`Row ${i + 1}: URN is required`, 400);
        if (!orderNumber) return errorResponse(`Row ${i + 1}: Order ID is required`, 400);
        if (!deliveryDate) return errorResponse(`Row ${i + 1} (Order #${orderNumber}): Date is required`, 400);
        if (!amt.valid) return errorResponse(`Row ${i + 1} (Order #${orderNumber}): Valid Total Amount (0 or greater) is required`, 400);

        if (seenOrders.has(orderNumber)) {
          return errorResponse(`Duplicate Order ID in batch: ${orderNumber}`, 400);
        }
        seenOrders.add(orderNumber);

        normalizedRows.push({
          chain_id: chainId,
          branch_id: targetBranchId,
          urn,
          patient_name: patientName,
          delivery_date: deliveryDate,
          total_amount: amt.value,
          cancellation_reason: reason,
          notes: reason,
          order_number: orderNumber,
          created_by: staffName,
        });
      }

      const orderNumbers = [...seenOrders];
      const [{ data: existingActive, error: actErr }, { data: existingClaimed, error: clmErr }] = await Promise.all([
        supabase
          .from('cancelled_deliveries')
          .select('order_number')
          .eq('chain_id', chainId)
          .in('order_number', orderNumbers),
        supabase
          .from('claimed_deliveries')
          .select('order_number')
          .eq('chain_id', chainId)
          .in('order_number', orderNumbers),
      ]);

      if (actErr) return errorResponse(actErr.message, 500);
      if (clmErr) return errorResponse(clmErr.message, 500);

      const duplicates = [
        ...new Set([
          ...(existingActive || []).map((r) => r.order_number),
          ...(existingClaimed || []).map((r) => r.order_number),
        ].filter(Boolean)),
      ];

      if (duplicates.length > 0) {
        return jsonResponse(
          { error: `Order ID(s) already exist: ${duplicates.join(', ')}`, duplicates },
          409
        );
      }

      const { data, error } = await supabase
        .from('cancelled_deliveries')
        .insert(normalizedRows)
        .select();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ inserted: data?.length || normalizedRows.length, entries: data || [] }, 201);
    }

    // Single entry mode
    const {
      urn,
      patient_name,
      delivery_date,
      total_amount,
      cancellation_reason,
      notes,
      order_number,
      created_by,
      branch_id: bodyBranchId,
    } = body;
    const targetBranchId = bodyBranchId ? Number(bodyBranchId) : branchId;
    const cleanedUrn = String(urn || '').trim();
    const cleanedOrder = String(order_number || '').trim();
    const mergedReason = String(cancellation_reason ?? notes ?? '').trim();

    if (!cleanedUrn || !delivery_date) {
      return errorResponse('urn and delivery_date are required', 400);
    }
    if (!targetBranchId) return errorResponse('Please select a branch first', 400);

    let parsedAmount = null;
    if (total_amount !== undefined && total_amount !== '' && total_amount !== null) {
      const amt = parseAmount(total_amount);
      if (!amt.valid) return errorResponse('Valid Total Amount (0 or greater) is required', 400);
      parsedAmount = amt.value;
    }

    if (created_by) {
      const perm = await checkStaffBranchPermission(chainId, created_by, targetBranchId);
      if (!perm.allowed) return errorResponse(perm.error, 403);
    }

    if (cleanedOrder) {
      const [{ data: actDup }, { data: clmDup }] = await Promise.all([
        supabase
          .from('cancelled_deliveries')
          .select('id')
          .eq('chain_id', chainId)
          .eq('order_number', cleanedOrder)
          .limit(1),
        supabase
          .from('claimed_deliveries')
          .select('id')
          .eq('chain_id', chainId)
          .eq('order_number', cleanedOrder)
          .limit(1),
      ]);

      if ((actDup && actDup.length > 0) || (clmDup && clmDup.length > 0)) {
        return jsonResponse(
          { error: `Order ID ${cleanedOrder} already exists`, duplicates: [cleanedOrder] },
          409
        );
      }
    }

    const { data, error } = await supabase
      .from('cancelled_deliveries')
      .insert({
        chain_id: chainId,
        branch_id: targetBranchId,
        urn: cleanedUrn,
        patient_name: String(patient_name || '').trim(),
        delivery_date,
        total_amount: parsedAmount,
        cancellation_reason: mergedReason,
        notes: mergedReason,
        order_number: cleanedOrder,
        created_by: String(created_by || '').trim(),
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
      const { claimed_by, claim_comment, comment } = body;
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

      const mergedReason = row.cancellation_reason || row.notes || '';
      const cleanedComment = String(claim_comment ?? comment ?? '').trim();
      const baseArchivePayload = {
        chain_id: chainId,
        branch_id: row.branch_id,
        original_id: row.id,
        urn: row.urn,
        patient_name: row.patient_name,
        delivery_date: row.delivery_date,
        order_number: row.order_number || '',
        total_amount: row.total_amount ?? null,
        cancellation_reason: mergedReason,
        notes: row.notes || mergedReason,
        created_by: row.created_by || '',
        claimed_by,
        claimed_at: new Date().toISOString(),
      };

      let { error: archiveErr } = await supabase
        .from('claimed_deliveries')
        .insert({ ...baseArchivePayload, claim_comment: cleanedComment });

      // Fallback if claim_comment column has not been migrated yet
      if (archiveErr && archiveErr.message?.includes('claim_comment')) {
        const fallbackNotes = cleanedComment
          ? [baseArchivePayload.notes, `[Claim Comment] ${cleanedComment}`].filter(Boolean).join(' — ')
          : baseArchivePayload.notes;
        ({ error: archiveErr } = await supabase
          .from('claimed_deliveries')
          .insert({ ...baseArchivePayload, notes: fallbackNotes }));
      }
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
