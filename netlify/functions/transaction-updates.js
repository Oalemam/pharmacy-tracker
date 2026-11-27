import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { checkStaffBranchPermission } from './_shared/branch-helper.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (req.method === 'POST') {
    const body = await req.json();
    const { transaction_id, update_text, user_name } = body;

    if (!transaction_id || !update_text || !user_name) {
      return errorResponse('transaction_id, update_text, and user_name are required', 400);
    }

    const { data: tx } = await supabase
      .from('transactions')
      .select('id, branch_id, is_closed')
      .eq('id', transaction_id)
      .eq('chain_id', auth.chain_id)
      .single();

    if (!tx) return errorResponse('Transaction not found', 404);
    if (tx.is_closed) return errorResponse('Transaction is closed and archived. No further updates can be entered.', 400);

    const perm = await checkStaffBranchPermission(auth.chain_id, user_name, tx.branch_id);
    if (!perm.allowed) return errorResponse(perm.error, 403);

    const { data, error } = await supabase
      .from('transaction_updates')
      .insert({ transaction_id, update_text, user_name })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/transaction-updates',
};
