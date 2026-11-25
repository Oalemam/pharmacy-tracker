import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);

  // GET /api/pending-stocks
  if (req.method === 'GET') {
    if (url.searchParams.get('archive') === 'true') {
      const { data, error } = await supabase
        .from('pending_stocks_archive')
        .select('*')
        .order('archived_at', { ascending: false });
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data || []);
    }

    const { data, error } = await supabase
      .from('pending_stocks')
      .select('*')
      .in('status', ['pending', 'available'])
      .order('status', { ascending: false }) // 'pending' < 'available' alphabetically, so we sort manually below
      .order('flagged_available_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });

    if (error) return errorResponse(error.message, 500);

    // Sort: available first, then pending
    const sorted = [
      ...(data || []).filter((r) => r.status === 'available'),
      ...(data || []).filter((r) => r.status === 'pending'),
    ];

    return jsonResponse(sorted);
  }

  // POST /api/pending-stocks
  if (req.method === 'POST') {
    const body = await req.json();
    const { urn, patient_name, medication, created_by } = body;

    if (!urn || !medication || !created_by) {
      return errorResponse('urn, medication, and created_by are required', 400);
    }
    if (!/^\d{7}$/.test(urn)) {
      return errorResponse('URN must be exactly 7 digits', 400);
    }

    const { data, error } = await supabase
      .from('pending_stocks')
      .insert({ urn, patient_name: patient_name || '', medication, created_by })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  // PATCH /api/pending-stocks?id=X&action=flag_available|acknowledge
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    const action = url.searchParams.get('action');
    if (!id) return errorResponse('id parameter required', 400);

    if (action === 'flag_available') {
      const body = await req.json().catch(() => ({}));
      const { flagged_by } = body;
      if (!flagged_by) return errorResponse('flagged_by is required', 400);

      const { data, error } = await supabase
        .from('pending_stocks')
        .update({
          status: 'available',
          flagged_available_at: new Date().toISOString(),
          flagged_by,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data);
    }

    if (action === 'flag_unavailable') {
      const body = await req.json().catch(() => ({}));
      const { unflagged_by } = body;
      if (!unflagged_by) return errorResponse('unflagged_by is required', 400);

      const { data, error } = await supabase
        .from('pending_stocks')
        .update({
          status: 'pending',
          flagged_available_at: null,
          flagged_by: unflagged_by,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data);
    }

    if (action === 'acknowledge') {
      const body = await req.json();
      const { acknowledged_by, acknowledge_comment } = body;
      if (!acknowledged_by) return errorResponse('acknowledged_by is required', 400);

      // Fetch original row
      const { data: row, error: fetchErr } = await supabase
        .from('pending_stocks')
        .select('*')
        .eq('id', id)
        .single();
      if (fetchErr || !row) return errorResponse('Record not found', 404);

      // Insert into archive
      const { error: archiveErr } = await supabase.from('pending_stocks_archive').insert({
        original_id: row.id,
        urn: row.urn,
        patient_name: row.patient_name,
        medication: row.medication,
        acknowledged_by,
        acknowledge_comment: acknowledge_comment || '',
        acknowledged_at: new Date().toISOString(),
        created_by: row.created_by,
        created_at: row.created_at,
      });
      if (archiveErr) return errorResponse(archiveErr.message, 500);

      // Delete from active
      const { error: delErr } = await supabase.from('pending_stocks').delete().eq('id', id);
      if (delErr) return errorResponse(delErr.message, 500);

      return jsonResponse({ success: true, archived: true });
    }

    return errorResponse('Unknown action', 400);
  }

  // DELETE /api/pending-stocks?id=X (admin only)
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);
    const { error } = await supabase.from('pending_stocks').delete().eq('id', id);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/pending-stocks',
};
