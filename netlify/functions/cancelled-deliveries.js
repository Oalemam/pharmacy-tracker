import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);

  // GET /api/cancelled-deliveries
  if (req.method === 'GET') {
    if (url.searchParams.get('archive') === 'true') {
      const { data, error } = await supabase
        .from('claimed_deliveries')
        .select('*')
        .order('claimed_at', { ascending: false });
      if (error) return errorResponse(error.message, 500);
      return jsonResponse(data || []);
    }

    const { data, error } = await supabase
      .from('cancelled_deliveries')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data || []);
  }

  // POST /api/cancelled-deliveries
  if (req.method === 'POST') {
    const body = await req.json();
    const { urn, patient_name, delivery_date, notes, created_by } = body;

    if (!urn || !delivery_date || !created_by) {
      return errorResponse('urn, delivery_date, and created_by are required', 400);
    }
    if (!/^\d{7}$/.test(urn)) {
      return errorResponse('URN must be exactly 7 digits', 400);
    }

    const { data, error } = await supabase
      .from('cancelled_deliveries')
      .insert({ urn, patient_name: patient_name || '', delivery_date, notes: notes || '', created_by })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  // PATCH /api/cancelled-deliveries?id=X&action=claim
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    const action = url.searchParams.get('action');
    if (!id) return errorResponse('id parameter required', 400);

    if (action === 'claim') {
      const body = await req.json();
      const { claimed_by } = body;
      if (!claimed_by) return errorResponse('claimed_by is required', 400);

      const { data: row, error: fetchErr } = await supabase
        .from('cancelled_deliveries')
        .select('*')
        .eq('id', id)
        .single();
      if (fetchErr || !row) return errorResponse('Record not found', 404);

      const { error: archiveErr } = await supabase.from('claimed_deliveries').insert({
        original_id: row.id,
        urn: row.urn,
        patient_name: row.patient_name,
        delivery_date: row.delivery_date,
        claimed_by,
        claimed_at: new Date().toISOString(),
      });
      if (archiveErr) return errorResponse(archiveErr.message, 500);

      const { error: delErr } = await supabase.from('cancelled_deliveries').delete().eq('id', id);
      if (delErr) return errorResponse(delErr.message, 500);

      return jsonResponse({ success: true, claimed: true });
    }

    return errorResponse('Unknown action', 400);
  }

  // DELETE /api/cancelled-deliveries?id=X (admin only)
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);
    const { error } = await supabase.from('cancelled_deliveries').delete().eq('id', id);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/cancelled-deliveries',
};
