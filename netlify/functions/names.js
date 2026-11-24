import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { requireAdmin } from './_shared/admin-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  // GET /api/names - Accessible by all authenticated users to populate dropdown
  if (req.method === 'GET') {
    try {
      // 1. Try to fetch from staff_users table
      const { data: staffList, error } = await supabase
        .from('staff_users')
        .select('name')
        .order('name', { ascending: true });

      if (!error && staffList && staffList.length > 0) {
        return jsonResponse(staffList.map((s) => s.name));
      }

      // 2. Fallback to existing historical names if staff_users is empty or not yet created
      const [r1, r2, r3, r4, r5] = await Promise.all([
        supabase.from('claim_status_log').select('user_name'),
        supabase.from('claim_events').select('user_name'),
        supabase.from('claims').select('created_by'),
        supabase.from('transactions').select('created_by'),
        supabase.from('claim_attachments').select('uploaded_by'),
      ]);

      const nameSet = new Set();
      (r1.data || []).forEach((r) => r.user_name && nameSet.add(r.user_name.trim()));
      (r2.data || []).forEach((r) => r.user_name && nameSet.add(r.user_name.trim()));
      (r3.data || []).forEach((r) => r.created_by && nameSet.add(r.created_by.trim()));
      (r4.data || []).forEach((r) => r.created_by && nameSet.add(r.created_by.trim()));
      (r5.data || []).forEach((r) => r.uploaded_by && nameSet.add(r.uploaded_by.trim()));

      const fallbackNames = [...nameSet].filter(Boolean).sort((a, b) => a.localeCompare(b));

      // If staff_users table exists and is empty, seed it with fallback names
      if (!error && staffList && staffList.length === 0 && fallbackNames.length > 0) {
        try {
          await supabase.from('staff_users').insert(fallbackNames.map((name) => ({ name })));
        } catch (_) {}
      }

      return jsonResponse(fallbackNames);
    } catch (err) {
      return errorResponse(err.message, 500);
    }
  }

  // Admin-only operations for managing usernames
  try {
    requireAdmin(req);
  } catch (res) {
    return res;
  }

  // POST /api/names - Add a new staff username
  if (req.method === 'POST') {
    try {
      const body = await req.json();
      const name = body.name?.trim();
      if (!name) return errorResponse('User name is required', 400);

      const { data, error } = await supabase
        .from('staff_users')
        .insert({ name })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          return errorResponse('User name already exists', 409);
        }
        return errorResponse(error.message, 500);
      }

      return jsonResponse(data, 201);
    } catch (err) {
      return errorResponse(err.message, 500);
    }
  }

  // DELETE /api/names?name=X - Delete a staff username
  if (req.method === 'DELETE') {
    try {
      const url = new URL(req.url);
      const name = url.searchParams.get('name');
      if (!name) return errorResponse('Missing name query parameter', 400);

      const { error } = await supabase
        .from('staff_users')
        .delete()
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
