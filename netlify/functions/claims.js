import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { getScope, checkStaffBranchPermission } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);
  const { chainId, branchId } = getScope(req, auth);

  // GET /api/claims?tab=pending|resolved|not-actioned&urn=X&from=DATE&to=DATE
  if (req.method === 'GET') {
    const tab = url.searchParams.get('tab') || 'pending';
    const urnFilter = url.searchParams.get('urn');
    const highCostFilter = url.searchParams.get('high_cost');
    const hdmFilter = url.searchParams.get('hdm');
    const fromDate = url.searchParams.get('from');
    const toDate = url.searchParams.get('to');
    const allDates = url.searchParams.get('all_dates') === 'true';

    let query = supabase.from('claims').select('*, branches(name)').eq('chain_id', chainId);
    if (branchId) {
      query = query.eq('branch_id', branchId);
    }

    if (tab === 'pending') {
      query = query.eq('resolved', false);
    } else if (tab === 'resolved') {
      query = query.eq('resolved', true);
    } else if (tab === 'not-actioned') {
      const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
      query = query.eq('resolved', false).lt('updated_at', cutoff);
    }

    if (highCostFilter === 'true') {
      query = query.eq('is_high_cost', true);
    }

    if (hdmFilter === 'true') {
      query = query.eq('is_hdm', true);
    }

    if (urnFilter) {
      query = query.ilike('urn', `%${urnFilter}%`);
    }

    if (!allDates) {
      if (fromDate && toDate) {
        query = query.gte('entry_date', fromDate).lte('entry_date', toDate);
      } else {
        const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000)
          .toISOString().split('T')[0];
        query = query.gte('entry_date', thirtyOneDaysAgo);
      }
    }

    query = query.order('updated_at', { ascending: false }).limit(300);

    const { data: claims, error } = await query;
    if (error) return errorResponse(error.message, 500);

    // Fetch status logs and attachment counts for these claims
    const claimIds = claims.map((c) => c.id);

    let statusLogs = [];
    let attachmentCounts = [];

    if (claimIds.length > 0) {
      const [{ data: logs }, { data: attachments }] = await Promise.all([
        supabase
          .from('claim_status_log')
          .select('id, claim_id, status_text, user_name, created_at')
          .in('claim_id', claimIds)
          .order('created_at', { ascending: false }),
        supabase
          .from('claim_attachments')
          .select('claim_id')
          .in('claim_id', claimIds),
      ]);
      statusLogs = logs || [];
      
      const countMap = {};
      (attachments || []).forEach((a) => {
        countMap[a.claim_id] = (countMap[a.claim_id] || 0) + 1;
      });
      attachmentCounts = countMap;
    }

    // Group status logs by claim_id
    const logsByClaimId = {};
    statusLogs.forEach((log) => {
      if (!logsByClaimId[log.claim_id]) logsByClaimId[log.claim_id] = [];
      logsByClaimId[log.claim_id].push(log);
    });

    const enrichedClaims = claims.map((claim) => ({
      ...claim,
      branch_name: claim.branches?.name || '',
      status_entries: logsByClaimId[claim.id] || [],
      attachment_count: attachmentCounts[claim.id] || 0,
    }));

    return jsonResponse(enrichedClaims);
  }

  // POST /api/claims
  if (req.method === 'POST') {
    const body = await req.json();
    const { urn, patient_name, is_high_cost, is_hdm, entry_date, created_by, initial_status, branch_id: bodyBranchId } = body;
    const targetBranchId = bodyBranchId ? Number(bodyBranchId) : branchId;

    if (!urn || !created_by) {
      return errorResponse('URN and created_by are required', 400);
    }
    if (!targetBranchId) {
      return errorResponse('Please select a branch first', 400);
    }

    const perm = await checkStaffBranchPermission(chainId, created_by, targetBranchId);
    if (!perm.allowed) return errorResponse(perm.error, 403);

    const { data: claim, error } = await supabase
      .from('claims')
      .insert({
        chain_id: chainId,
        branch_id: targetBranchId,
        urn,
        patient_name: patient_name || '',
        is_high_cost: Boolean(is_high_cost),
        is_hdm: Boolean(is_hdm),
        entry_date: entry_date || new Date().toISOString().split('T')[0],
        created_by,
        status_latest: initial_status || '',
      })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);

    // Log creation event
    await supabase.from('claim_events').insert({
      chain_id: chainId,
      branch_id: targetBranchId,
      claim_id: claim.id,
      urn: claim.urn,
      event_type: 'created',
      detail: `Claim created with entry date ${claim.entry_date}`,
      user_name: created_by,
      role: auth.role,
    });

    // If initial status provided, log it
    if (initial_status) {
      await supabase.from('claim_status_log').insert({
        chain_id: chainId,
        branch_id: targetBranchId,
        claim_id: claim.id,
        urn: claim.urn,
        status_text: initial_status,
        user_name: created_by,
        role: auth.role,
      });
    }

    return jsonResponse(claim, 201);
  }

  // PATCH /api/claims?id=X
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const body = await req.json();
    const { resolved, user_name, comment, entry_date, is_high_cost, is_hdm, patient_name } = body;

    const updateData = { updated_at: new Date().toISOString() };

    if (typeof resolved === 'boolean') {
      updateData.resolved = resolved;
      if (comment && comment.trim()) {
        updateData.status_latest = `[Resolved] ${comment.trim()}`;
      }
    }

    if (typeof is_high_cost === 'boolean') {
      updateData.is_high_cost = is_high_cost;
    }

    if (typeof is_hdm === 'boolean') {
      updateData.is_hdm = is_hdm;
    }

    if (patient_name !== undefined) {
      updateData.patient_name = patient_name;
    }

    if (entry_date !== undefined) {
      if (auth.role !== 'admin') {
        return errorResponse('Only admin can change entry_date', 403);
      }
      updateData.entry_date = entry_date;
    }

    const { data: existingClaim } = await supabase
      .from('claims')
      .select('id, branch_id')
      .eq('id', id)
      .eq('chain_id', chainId)
      .single();
    if (!existingClaim) return errorResponse('Claim not found', 404);

    if (user_name) {
      const perm = await checkStaffBranchPermission(chainId, user_name, existingClaim.branch_id);
      if (!perm.allowed) return errorResponse(perm.error, 403);
    }

    const { data: claim, error } = await supabase
      .from('claims')
      .update(updateData)
      .eq('id', id)
      .eq('chain_id', chainId)
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);

    // Log resolve/unresolve event and append status log if comment exists
    if (typeof resolved === 'boolean') {
      const eventDetail = comment && comment.trim()
        ? `${resolved ? 'Claim resolved' : 'Claim un-resolved'}: ${comment.trim()}`
        : (resolved ? 'Claim resolved' : 'Claim un-resolved');

      await supabase.from('claim_events').insert({
        chain_id: chainId,
        branch_id: claim.branch_id,
        claim_id: claim.id,
        urn: claim.urn,
        event_type: resolved ? 'resolved' : 'unresolved',
        detail: eventDetail,
        user_name: user_name || 'Unknown',
        role: auth.role,
      });

      if (comment && comment.trim()) {
        await supabase.from('claim_status_log').insert({
          chain_id: chainId,
          branch_id: claim.branch_id,
          claim_id: claim.id,
          urn: claim.urn,
          status_text: `[Resolution Note] ${comment.trim()}`,
          user_name: user_name || 'Unknown',
          role: auth.role,
        });
      }
    }

    return jsonResponse(claim);
  }

  // DELETE /api/claims?id=X
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') {
      return errorResponse('Admin access required', 403);
    }

    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const { error } = await supabase.from('claims').delete().eq('id', id).eq('chain_id', chainId);
    if (error) return errorResponse(error.message, 500);

    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/claims',
};
