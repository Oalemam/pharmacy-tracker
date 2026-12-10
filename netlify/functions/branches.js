import { supabase } from './_shared/supabase.js';
import { verifyAuth } from './_shared/auth-middleware.js';
import { requireAdmin } from './_shared/admin-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const auth = verifyAuth(req);
  if (!auth) return errorResponse('Unauthorized', 401);

  if (!auth.chain_id) {
    return errorResponse('No chain associated with this session', 400);
  }

  const url = new URL(req.url);

  // GET /api/branches — list all branches in the authenticated chain
  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('branches')
      .select('*')
      .eq('chain_id', auth.chain_id)
      .order('id', { ascending: true });

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data || []);
  }

  // Admin-only operations
  try {
    requireAdmin(req);
  } catch (res) {
    return res;
  }

  // POST /api/branches — add a branch to the chain
  if (req.method === 'POST') {
    const body = await req.json();
    const name = (body.name || '').trim();
    if (!name) return errorResponse('Branch name is required', 400);

    const { data, error } = await supabase
      .from('branches')
      .insert({ chain_id: auth.chain_id, name })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') return errorResponse('Branch already exists in this chain', 409);
      return errorResponse(error.message, 500);
    }

    return jsonResponse(data, 201);
  }

  // PATCH /api/branches?settings=true — update chain settings (hidden_tabs, tab_config)
  if (req.method === 'PATCH' && url.searchParams.get('settings') === 'true') {
    const body = await req.json();
    const updates = {};
    if (Array.isArray(body.tab_config)) {
      updates.tab_config = body.tab_config;
      const tabHidden = body.tab_config.filter((t) => t.hidden).map((t) => t.key);
      const extraFlags = Array.isArray(body.hidden_tabs)
        ? body.hidden_tabs.filter((k) => String(k).startsWith('__'))
        : [];
      updates.hidden_tabs = [...new Set([...tabHidden, ...extraFlags])];
    } else if (Array.isArray(body.hidden_tabs)) {
      updates.hidden_tabs = body.hidden_tabs;
    }

    if (Array.isArray(body.claim_filters)) {
      updates.claim_filters = body.claim_filters;
    }

    const { data, error } = await supabase
      .from('chains')
      .update(updates)
      .eq('id', auth.chain_id)
      .select('*')
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data);
  }

  // PATCH /api/branches?id=X — rename a branch
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    const body = await req.json();
    const name = (body.name || '').trim();
    if (!id || !name) return errorResponse('id and name are required', 400);

    const { data, error } = await supabase
      .from('branches')
      .update({ name })
      .eq('id', id)
      .eq('chain_id', auth.chain_id)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') return errorResponse('Branch name already exists', 409);
      return errorResponse(error.message, 500);
    }
    return jsonResponse(data);
  }

  // DELETE /api/branches?id=X
  if (req.method === 'DELETE') {
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const { error } = await supabase
      .from('branches')
      .delete()
      .eq('id', id)
      .eq('chain_id', auth.chain_id);

    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/branches',
};
