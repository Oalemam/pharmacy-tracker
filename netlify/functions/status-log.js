import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { checkStaffBranchPermission } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  const body = await req.json();
  const { claim_id, claim_ids, status_text, user_name, bulk } = body;

  if (!status_text || !user_name) {
    return errorResponse('status_text and user_name are required', 400);
  }

  const chainId = auth.chain_id;

  // Bulk update
  if (bulk && Array.isArray(claim_ids)) {
    const { data: claims } = await supabase
      .from('claims')
      .select('id, urn, branch_id')
      .eq('chain_id', chainId)
      .in('id', claim_ids);

    if (!claims || claims.length === 0) {
      return errorResponse('No claims found', 404);
    }

    for (const c of claims) {
      const perm = await checkStaffBranchPermission(chainId, user_name, c.branch_id);
      if (!perm.allowed) return errorResponse(perm.error, 403);
    }

    const logEntries = claims.map((c) => ({
      chain_id: chainId,
      branch_id: c.branch_id,
      claim_id: c.id,
      urn: c.urn,
      status_text,
      user_name,
      role: auth.role,
    }));

    const { error: logError } = await supabase
      .from('claim_status_log')
      .insert(logEntries);

    if (logError) return errorResponse(logError.message, 500);

    const now = new Date().toISOString();
    for (const c of claims) {
      await supabase
        .from('claims')
        .update({ status_latest: status_text, updated_at: now })
        .eq('id', c.id);
    }

    return jsonResponse({ success: true, updated: claims.length });
  }

  // Single update
  if (!claim_id) return errorResponse('claim_id is required', 400);

  const { data: claim } = await supabase
    .from('claims')
    .select('id, urn, branch_id')
    .eq('id', claim_id)
    .eq('chain_id', chainId)
    .single();

  if (!claim) return errorResponse('Claim not found', 404);

  const perm = await checkStaffBranchPermission(chainId, user_name, claim.branch_id);
  if (!perm.allowed) return errorResponse(perm.error, 403);

  const { error: logError } = await supabase
    .from('claim_status_log')
    .insert({
      chain_id: chainId,
      branch_id: claim.branch_id,
      claim_id: claim.id,
      urn: claim.urn,
      status_text,
      user_name,
      role: auth.role,
    });

  if (logError) return errorResponse(logError.message, 500);

  await supabase
    .from('claims')
    .update({
      status_latest: status_text,
      updated_at: new Date().toISOString(),
    })
    .eq('id', claim.id);

  return jsonResponse({ success: true });
};

export const config = {
  path: '/api/status-log',
};
