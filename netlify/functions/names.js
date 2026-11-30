import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { requireAdmin } from './_shared/admin-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (!auth.chain_id) return jsonResponse([]);

  const url = new URL(req.url);

  // GET /api/names
  if (req.method === 'GET') {
    try {
      const detailed = url.searchParams.get('detailed') === 'true';
      const { data: staffList, error } = await supabase
        .from('staff_users')
        .select('name, branch_ids')
        .eq('chain_id', auth.chain_id)
        .order('name', { ascending: true });

      if (!error && staffList && staffList.length > 0) {
        if (detailed) {
          return jsonResponse(
            staffList.map((s) => ({
              name: s.name,
              branch_ids: Array.isArray(s.branch_ids) ? s.branch_ids : [],
            }))
          );
        }
        return jsonResponse(staffList.map((s) => s.name));
      }

      return jsonResponse([]);
    } catch (err) {
      return errorResponse(err.message, 500);
    }
  }

  // Admin-only operations for managing usernames & branch assignments
  try {
    requireAdmin(req);
  } catch (res) {
    return res;
  }

  // POST /api/names - Add a new staff username with optional branch_ids
  if (req.method === 'POST') {
    try {
      const body = await req.json();
      const name = body.name?.trim();
      const branch_ids = Array.isArray(body.branch_ids) ? body.branch_ids.map(Number) : [];
      if (!name) return errorResponse('User name is required', 400);

      const { data, error } = await supabase
        .from('staff_users')
        .insert({ chain_id: auth.chain_id, name, branch_ids })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') return errorResponse('User name already exists in this chain', 409);
        return errorResponse(error.message, 500);
      }

      return jsonResponse(data, 201);
    } catch (err) {
      return errorResponse(err.message, 500);
    }
  }

  // PATCH /api/names - Update branch_ids for a staff username
  if (req.method === 'PATCH') {
    try {
      const body = await req.json();
      const name = body.name?.trim();
      const branch_ids = Array.isArray(body.branch_ids) ? body.branch_ids.map(Number) : [];
      if (!name) return errorResponse('User name is required', 400);

      const { data, error } = await supabase
        .from('staff_users')
        .update({ branch_ids })
        .eq('chain_id', auth.chain_id)
        .eq('name', name)
        .select()
        .single();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data);
    } catch (err) {
      return errorResponse(err.message, 500);
    }
  }

  // DELETE /api/names?name=X - Delete a staff username
  if (req.method === 'DELETE') {
    try {
      const name = url.searchParams.get('name');
      if (!name) return errorResponse('Missing name query parameter', 400);

      const { error } = await supabase
        .from('staff_users')
        .delete()
        .eq('chain_id', auth.chain_id)
        .eq('name', name);

      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ success: true, deleted: name });
    } catch (err) {
      return errorResponse(err.message, 500);
    }
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/names',
};
