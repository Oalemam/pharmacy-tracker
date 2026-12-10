import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { supabase } from './_shared/supabase.js';
import { fetchDashboardStats } from './dashboard.js';
import { jsonResponse, errorResponse, handleOptions, setCookie, clearCookie } from './_shared/response.js';

const JWT_SECRET = process.env.JWT_SECRET;
const SUPER_ADMIN_PASSWORD_HASH = process.env.SUPER_ADMIN_PASSWORD_HASH;
const SUPER_ADMIN_FALLBACK = 'Dragonform@1';

export default async (req) => {
  if (req.method === 'OPTIONS') return handleOptions();

  const url = new URL(req.url);
  const path = url.pathname.split('/').pop();

  if (req.method === 'POST' && path === 'login') {
    try {
      const { chainCode, password, superAdmin } = await req.json();
      if (!password) return errorResponse('Password required', 400);

      // Super Admin login
      if (superAdmin) {
        const isValidSuper = SUPER_ADMIN_PASSWORD_HASH
          ? bcrypt.compareSync(password, SUPER_ADMIN_PASSWORD_HASH)
          : password === SUPER_ADMIN_FALLBACK;

        if (!isValidSuper) {
          return errorResponse('Invalid Super Admin password', 401);
        }

        const payload = { role: 'super_admin', chain_id: null, chain_code: null, chain_name: 'Super Admin' };
        const token = jwt.sign(payload, JWT_SECRET);
        return jsonResponse(payload, 200, {
          'Set-Cookie': setCookie('auth', token),
        });
      }

      // Chain portal login
      const code = (chainCode || '').trim().toUpperCase();
      if (!code) return errorResponse('Chain Code is required', 400);

      const { data: chain, error } = await supabase
        .from('chains')
        .select('*')
        .eq('code', code)
        .eq('active', true)
        .maybeSingle();

      if (error || !chain) {
        return errorResponse('Invalid Chain Code or password', 401);
      }

      const isAdmin = bcrypt.compareSync(password, chain.admin_password_hash);
      const isUser = !isAdmin && bcrypt.compareSync(password, chain.user_password_hash);

      if (!isAdmin && !isUser) {
        return errorResponse('Invalid Chain Code or password', 401);
      }

      const [{ data: branches }, { data: staffUsers }, { data: presets }] = await Promise.all([
        supabase.from('branches').select('*').eq('chain_id', chain.id).order('id', { ascending: true }),
        supabase.from('staff_users').select('name, branch_ids').eq('chain_id', chain.id).order('name', { ascending: true }),
        supabase.from('status_presets').select('id, label, sort_order').order('sort_order', { ascending: true }),
      ]);

      const defaultBranchId = isAdmin ? null : (branches?.[0]?.id || null);
      const dashboard = await fetchDashboardStats(chain.id, defaultBranchId);

      const payload = {
        role: isAdmin ? 'admin' : 'user',
        chain_id: chain.id,
        chain_code: chain.code,
        chain_name: chain.name,
        urn_label: chain.urn_label || 'URN',
        urn_length: chain.urn_length || 7,
      };
      const token = jwt.sign(payload, JWT_SECRET);

      return jsonResponse({
        ...payload,
        hidden_tabs: Array.isArray(chain.hidden_tabs) ? chain.hidden_tabs : [],
        tab_config: Array.isArray(chain.tab_config) ? chain.tab_config : [],
        claim_filters: Array.isArray(chain.claim_filters) ? chain.claim_filters : [],
        branches: branches || [],
        staff_users: (staffUsers || []).map((s) => ({
          name: s.name,
          branch_ids: Array.isArray(s.branch_ids) ? s.branch_ids : [],
        })),
        presets: presets || [],
        dashboard,
      }, 200, {
        'Set-Cookie': setCookie('auth', token),
      });
    } catch (err) {
      return errorResponse('Login failed: ' + err.message, 500);
    }
  }

  if (req.method === 'POST' && path === 'logout') {
    return jsonResponse({ message: 'Logged out' }, 200, {
      'Set-Cookie': clearCookie('auth'),
    });
  }

  if (req.method === 'GET' && path === 'verify') {
    try {
      const cookieHeader = req.headers.get('cookie') || '';
      const match = cookieHeader.match(/(?:^|;\s*)auth=([^;]*)/);
      if (!match) return errorResponse('Not authenticated', 401);
      const decoded = jwt.verify(match[1], JWT_SECRET);
      let urnLabel = decoded.urn_label || 'URN';
      let urnLength = decoded.urn_length || 7;
      let hiddenTabs = [];
      let tabConfig = [];
      let claimFilters = [];
      let branches = [];
      let staffUsers = [];
      let presets = [];
      let dashboard = null;

      if (decoded.chain_id) {
        const [{ data: chain }, { data: branchRows }, { data: staffRows }, { data: presetRows }] = await Promise.all([
          supabase.from('chains').select('*').eq('id', decoded.chain_id).maybeSingle(),
          supabase.from('branches').select('*').eq('chain_id', decoded.chain_id).order('id', { ascending: true }),
          supabase.from('staff_users').select('name, branch_ids').eq('chain_id', decoded.chain_id).order('name', { ascending: true }),
          supabase.from('status_presets').select('id, label, sort_order').order('sort_order', { ascending: true }),
        ]);
        if (chain?.urn_label) urnLabel = chain.urn_label;
        if (chain?.urn_length) urnLength = chain.urn_length;
        if (Array.isArray(chain?.hidden_tabs)) hiddenTabs = chain.hidden_tabs;
        if (Array.isArray(chain?.tab_config)) tabConfig = chain.tab_config;
        if (Array.isArray(chain?.claim_filters)) claimFilters = chain.claim_filters;
        branches = branchRows || [];
        staffUsers = (staffRows || []).map((s) => ({
          name: s.name,
          branch_ids: Array.isArray(s.branch_ids) ? s.branch_ids : [],
        }));
        presets = presetRows || [];
        const defaultBranchId = decoded.role === 'admin' ? null : (branches[0]?.id || null);
        dashboard = await fetchDashboardStats(decoded.chain_id, defaultBranchId);
      }

      return jsonResponse({
        role: decoded.role,
        chain_id: decoded.chain_id || null,
        chain_code: decoded.chain_code || null,
        chain_name: decoded.chain_name || null,
        urn_label: urnLabel,
        urn_length: urnLength,
        hidden_tabs: hiddenTabs,
        tab_config: tabConfig,
        claim_filters: claimFilters,
        branches,
        staff_users: staffUsers,
        presets,
        dashboard,
      });
    } catch {
      return errorResponse('Invalid token', 401);
    }
  }

  return errorResponse('Not found', 404);
};

export const config = {
  path: ['/api/auth/login', '/api/auth/logout', '/api/auth/verify'],
};
