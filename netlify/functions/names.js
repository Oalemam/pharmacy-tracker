import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (req.method !== 'GET') return errorResponse('Method not allowed', 405);

  // Gather distinct names from all tables
  const [r1, r2, r3, r4, r5] = await Promise.all([
    supabase.from('claim_status_log').select('user_name'),
    supabase.from('claim_events').select('user_name'),
    supabase.from('claims').select('created_by'),
    supabase.from('transactions').select('created_by'),
    supabase.from('claim_attachments').select('uploaded_by'),
  ]);

  const nameSet = new Set();
  (r1.data || []).forEach((r) => r.user_name && nameSet.add(r.user_name));
  (r2.data || []).forEach((r) => r.user_name && nameSet.add(r.user_name));
  (r3.data || []).forEach((r) => r.created_by && nameSet.add(r.created_by));
  (r4.data || []).forEach((r) => r.created_by && nameSet.add(r.created_by));
  (r5.data || []).forEach((r) => r.uploaded_by && nameSet.add(r.uploaded_by));

  const names = [...nameSet].sort((a, b) => a.localeCompare(b));

  return jsonResponse(names);
};

export const config = {
  path: '/api/names',
};
