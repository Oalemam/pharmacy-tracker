import bcrypt from 'bcryptjs';
import { supabase } from './_shared/supabase.js';
import { requireSuperAdmin } from './_shared/auth-middleware.js';
import { jsonResponse, errorResponse, handleOptions } from './_shared/response.js';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  try {
    requireSuperAdmin(req);
  } catch (res) {
    return res;
  }

  const url = new URL(req.url);

  // GET /api/chains — list all chains with branch counts
  if (req.method === 'GET') {
    const [{ data: chains, error }, { data: branches }] = await Promise.all([
      supabase.from('chains').select('id, code, name, urn_label, urn_length, active, created_at').order('created_at', { ascending: true }),
      supabase.from('branches').select('id, chain_id, name'),
    ]);

    if (error) return errorResponse(error.message, 500);

    const branchesByChain = {};
    (branches || []).forEach((b) => {
      if (!branchesByChain[b.chain_id]) branchesByChain[b.chain_id] = [];
      branchesByChain[b.chain_id].push(b);
    });

    const enriched = (chains || []).map((c) => ({
      ...c,
      branches: branchesByChain[c.id] || [],
    }));

    return jsonResponse(enriched);
  }

  // POST /api/chains — create a new pharmacy chain (+ default branch)
  if (req.method === 'POST') {
    const body = await req.json();
    const code = (body.code || '').trim().toUpperCase();
    const name = (body.name || '').trim();
    const adminPassword = body.admin_password;
    const userPassword = body.user_password;
    const urn_label = body.urn_label === 'MRN' ? 'MRN' : 'URN';
    const urn_length = body.urn_length ? Math.max(1, Math.min(20, parseInt(body.urn_length, 10))) : 7;
    const defaultBranch = (body.default_branch || 'Main Branch').trim();

    if (!code || !name || !adminPassword || !userPassword) {
      return errorResponse('code, name, admin_password, and user_password are required', 400);
    }

    const admin_password_hash = bcrypt.hashSync(adminPassword, 10);
    const user_password_hash = bcrypt.hashSync(userPassword, 10);

    const { data: chain, error } = await supabase
      .from('chains')
      .insert({ code, name, admin_password_hash, user_password_hash, urn_label, urn_length, active: true })
      .select('id, code, name, urn_label, urn_length, active, created_at')
      .single();

    if (error) {
      if (error.code === '23505') return errorResponse('Chain code already exists', 409);
      return errorResponse(error.message, 500);
    }

    if (defaultBranch) {
      await supabase.from('branches').insert({ chain_id: chain.id, name: defaultBranch });
    }

    return jsonResponse(chain, 201);
  }

  // PATCH /api/chains?id=X — update chain name, active status, or passwords
  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const body = await req.json();
    const updates = {};
    if (body.name !== undefined) updates.name = body.name.trim();
    if (typeof body.active === 'boolean') updates.active = body.active;
    if (body.urn_label === 'URN' || body.urn_label === 'MRN') updates.urn_label = body.urn_label;
    if (body.urn_length !== undefined) updates.urn_length = Math.max(1, Math.min(20, parseInt(body.urn_length, 10) || 7));
    if (body.admin_password) updates.admin_password_hash = bcrypt.hashSync(body.admin_password, 10);
    if (body.user_password) updates.user_password_hash = bcrypt.hashSync(body.user_password, 10);

    const { data, error } = await supabase
      .from('chains')
      .update(updates)
      .eq('id', id)
      .select('id, code, name, urn_label, urn_length, active, created_at')
      .single();

    if (error) return errorResponse(error.message, 500);
    return jsonResponse(data);
  }

  // DELETE /api/chains?id=X
  if (req.method === 'DELETE') {
    const id = url.searchParams.get('id');
    if (!id) return errorResponse('id parameter required', 400);

    const { error } = await supabase.from('chains').delete().eq('id', id);
    if (error) return errorResponse(error.message, 500);
    return jsonResponse({ success: true });
  }

  return errorResponse('Method not allowed', 405);
};

export const config = {
  path: '/api/chains',
};
