import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  // POST /api/transaction-updates
  if (req.method === 'POST') {
    const body = await req.json();
    const { transaction_id, update_text, user_name } = body;

    if (!transaction_id || !update_text || !user_name) {
      return errorResponse('transaction_id, update_text, and user_name are required', 400);
    }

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
