import { supabase } from './supabase.js';

/**
 * Resolves chain & branch scope from auth JWT and request URL (?branch_id=...).
 * Non-admin users cannot query "all" branches; they must query a specific branch_id.
 */
export function getScope(req, auth) {
  const url = new URL(req.url);
  const rawBranch = url.searchParams.get('branch_id');
  const chainId = auth.chain_id;

  if (auth.role === 'admin' && (!rawBranch || rawBranch === 'all')) {
    return { chainId, branchId: null, isAllBranches: true };
  }

  const parsed = Number(rawBranch);
  return {
    chainId,
    branchId: Number.isFinite(parsed) && parsed > 0 ? parsed : null,
    isAllBranches: false,
  };
}

/**
 * Checks whether a staff user is permitted to contribute to targetBranchId.
 * Unassigned staff (branch_ids = [] or null) can contribute to ALL branches in their chain.
 */
export async function checkStaffBranchPermission(chainId, userName, targetBranchId) {
  if (!userName || !targetBranchId) return { allowed: true };

  const { data } = await supabase
    .from('staff_users')
    .select('branch_ids')
    .eq('chain_id', chainId)
    .eq('name', userName.trim())
    .maybeSingle();

  if (!data || !Array.isArray(data.branch_ids) || data.branch_ids.length === 0) {
    return { allowed: true };
  }

  const allowed = data.branch_ids.map(Number).includes(Number(targetBranchId));
  if (!allowed) {
    return {
      allowed: false,
      error: `${userName} is not assigned to this branch and can only view it`,
    };
  }
  return { allowed: true };
}

/**
 * Validates URN/MRN format according to chain's configured urn_length (default 7).
 */
export async function validateUrn(chainId, urn, optional = false) {
  if (!urn) {
    if (optional) return { valid: true };
    return { valid: false, error: 'URN/MRN is required' };
  }
  const cleaned = String(urn).trim();
  if (!cleaned) {
    if (optional) return { valid: true };
    return { valid: false, error: 'URN/MRN is required' };
  }

  let expectedLength = 7;
  let label = 'URN';
  if (chainId) {
    const { data: chain } = await supabase
      .from('chains')
      .select('urn_label, urn_length')
      .eq('id', chainId)
      .maybeSingle();
    if (chain?.urn_length) expectedLength = chain.urn_length;
    if (chain?.urn_label) label = chain.urn_label;
  }

  const regex = new RegExp(`^\\d{${expectedLength}}$`);
  if (!regex.test(cleaned)) {
    return { valid: false, error: `${label} must be exactly ${expectedLength} digits` };
  }
  return { valid: true, cleaned };
}
