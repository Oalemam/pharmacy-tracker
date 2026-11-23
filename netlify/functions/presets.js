import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  const url = new URL(req.url);

  // GET /api/presets
  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('status_presets')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data);
  }

  // POST /api/presets (admin only)
  if (req.method === 'POST') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);

    const { label } = await req.json();
    if (!label) return errorResponse('label is required', 400);

    // Get max sort_order
    const { data: existing } = await supabase
      .from('status_presets')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1);

    const nextOrder = existing && existing.length > 0 ? existing[0].sort_order + 1 : 1;

    const { data, error } = await supabase
      .from('status_presets')
      .insert({ label, sort_order: nextOrder })
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data, 201);
  }

  // PATCH /api/presets?id=X (admin only)
  if (req.method === 'PATCH') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);

    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const body = await req.json();
    const updateData = {};
    if (body.label !== undefined) updateData.label = body.label;
    if (body.sort_order !== undefined) updateData.sort_order = body.sort_order;

    const { data, error } = await supabase
      .from('status_presets')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data);
  }

  // DELETE /api/presets?id=X (admin only)
  if (req.method === 'DELETE') {
    if (auth.role !== 'admin') return errorResponse('Admin access required', 403);

    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const { error } = await supabase.from('status_presets').delete().eq('id', id);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/presets',
};
