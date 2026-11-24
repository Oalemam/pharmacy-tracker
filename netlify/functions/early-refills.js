import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);

  // GET /api/early-refills
  if (req.method === 'GET') {
    if (url.searchParams.get('archive') === 'true') {
      const { data, error } = await supabase
        .from('early_refills_archive')
        .select('*')
        .order('archived_at', { ascending: false });
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data || []);
    }

    // First: bulk-update status to 'due' for any upcoming entries whose date has arrived
    const today = new Date().toISOString().split('T')[0];
    await supabase
      .from('early_refills')
      .update({ status: 'due', updated_at: new Date().toISOString() })
      .lte('submission_date', today)
      .eq('status', 'upcoming');

    const { data, error } = await supabase
      .from('early_refills')
      .select('*')
      .in('status', ['upcoming', 'due'])
      .order('submission_date', { ascending: true });

    if (error) return errorResponse(error.message, 500);

    const rows = data || [];
    // Sort: due first, then upcoming; both sorted by submission_date ASC
    const sorted = [
      ...rows.filter((r) => r.status === 'due'),
      ...rows.filter((r) => r.status === 'upcoming'),
    ];

    const due_count = rows.filter((r) => r.status === 'due').length;

    return jsonResponse({ items: sorted, due_count });
  }

  // POST /api/early-refills
  if (req.method === 'POST') {
    const body = await req.json();
    const { urn, patient_name, submission_date, notes, created_by } = body;

    if (!urn || !patient_name || !submission_date || !created_by) {
      return errorResponse('urn, patient_name, submission_date, and created_by are required', 400);
    }
    if (!/^\d{7}$/.test(urn)) {
      return errorResponse('URN must be exactly 7 digits', 400);
    }

    const { data, error } = await supabase
      .from('early_refills')
      .insert({ urn, patient_name, submission_date, notes: notes || '', created_by, status: 'upcoming' })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  // PATCH /api/early-refills?id=X&action=done
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    const action = url.searchParams.get('action');
    if (!id) return errorResponse('id parameter required', 400);

    if (action === 'done') {
      const body = await req.json();
      const { completed_by, done_comment } = body;
      if (!completed_by) return errorResponse('completed_by is required', 400);

      const { data: row, error: fetchErr } = await supabase
        .from('early_refills')
        .select('*')
        .eq('id', id)
        .single();
      if (fetchErr || !row) return errorResponse('Record not found', 404);

      const { error: archiveErr } = await supabase.from('early_refills_archive').insert({
        original_id: row.id,
        urn: row.urn,
        patient_name: row.patient_name,
        submission_date: row.submission_date,
        notes: done_comment || row.notes || '',
        completed_by,
        completed_at: new Date().toISOString(),
        created_by: row.created_by,
        created_at: row.created_at,
      });
      if (archiveErr) return errorResponse(archiveErr.message, 500);

      const { error: delErr } = await supabase.from('early_refills').delete().eq('id', id);
      if (delErr) return errorResponse(delErr.message, 500);

      return jsonResponse({ success: true, archived: true });
    }

    return errorResponse('Unknown action', 400);
  }

  // DELETE /api/early-refills?id=X (admin only)
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);
    const { error } = await supabase.from('early_refills').delete().eq('id', id);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/early-refills',
};
