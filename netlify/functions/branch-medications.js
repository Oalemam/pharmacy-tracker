import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);

  // GET /api/branch-medications
  if (req.method === 'GET') {
    if (url.searchParams.get('archive') === 'true') {
      const { data, error } = await supabase
        .from('branch_medications_archive')
        .select('*')
        .order('archived_at', { ascending: false });
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data || []);
    }

    const { data, error } = await supabase
      .from('branch_medications')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data || []);
  }

  // POST /api/branch-medications
  if (req.method === 'POST') {
    const body = await req.json();
    const { urn, patient_name, medications, created_by } = body;

    if (!urn || !patient_name || !medications || !created_by) {
      return errorResponse('urn, patient_name, medications, and created_by are required', 400);
    }
    if (!/^\d{7}$/.test(urn)) {
      return errorResponse('URN must be exactly 7 digits', 400);
    }

    const { data, error } = await supabase
      .from('branch_medications')
      .insert({ urn, patient_name, medications, created_by, status: 'pending' })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  // PATCH /api/branch-medications?id=X&action=done
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    const action = url.searchParams.get('action');
    if (!id) return errorResponse('id parameter required', 400);

    if (action === 'done') {
      const body = await req.json();
      const { done_by, done_comment } = body;
      if (!done_by) return errorResponse('done_by is required', 400);

      const { data: row, error: fetchErr } = await supabase
        .from('branch_medications')
        .select('*')
        .eq('id', id)
        .single();
      if (fetchErr || !row) return errorResponse('Record not found', 404);

      const { error: archiveErr } = await supabase.from('branch_medications_archive').insert({
        original_id: row.id,
        urn: row.urn,
        patient_name: row.patient_name,
        medications: row.medications,
        done_comment: done_comment || '',
        done_by,
        done_at: new Date().toISOString(),
        created_by: row.created_by,
        created_at: row.created_at,
      });
      if (archiveErr) return errorResponse(archiveErr.message, 500);

      const { error: delErr } = await supabase.from('branch_medications').delete().eq('id', id);
      if (delErr) return errorResponse(delErr.message, 500);

      return jsonResponse({ success: true, archived: true });
    }

    return errorResponse('Unknown action', 400);
  }

  // DELETE /api/branch-medications?id=X (admin only)
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);
    const { error } = await supabase.from('branch_medications').delete().eq('id', id);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/branch-medications',
};
