import { useState, useEffect, useCallback } from 'react';
import { seedPresetsCache } from '../components/QuickStatusPresets';
import { clearAllCache } from '../utils/dataCache';

const API = '/api';

export function useAuth() {
  const [auth, setAuth] = useState({
    role: null,
    chain_id: null,
    chain_code: null,
    chain_name: null,
    urn_label: 'URN',
    urn_length: 7,
    hidden_tabs: [],
    tab_config: [],
    branches: [],
    staff_users: [],
    dashboard: null,
  });
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch(`${API}/auth/verify`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        seedPresetsCache(data.presets);
        setAuth({
          role: data.role,
          chain_id: data.chain_id || null,
          chain_code: data.chain_code || null,
          chain_name: data.chain_name || null,
          urn_label: data.urn_label || 'URN',
          urn_length: data.urn_length || 7,
          hidden_tabs: Array.isArray(data.hidden_tabs) ? data.hidden_tabs : [],
          tab_config: Array.isArray(data.tab_config) ? data.tab_config : [],
          branches: Array.isArray(data.branches) ? data.branches : [],
          staff_users: Array.isArray(data.staff_users) ? data.staff_users : [],
          dashboard: data.dashboard || null,
        });
      } else {
        setAuth({ role: null, chain_id: null, chain_code: null, chain_name: null, urn_label: 'URN', urn_length: 7, hidden_tabs: [], tab_config: [], branches: [], staff_users: [], dashboard: null });
      }
    } catch {
      setAuth({ role: null, chain_id: null, chain_code: null, chain_name: null, urn_label: 'URN', urn_length: 7, hidden_tabs: [], tab_config: [], branches: [], staff_users: [], dashboard: null });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async ({ chainCode, password, superAdmin = false }) => {
    clearAllCache();
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ chainCode, password, superAdmin }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Login failed');
    }
    const data = await res.json();
    seedPresetsCache(data.presets);
    setAuth({
      role: data.role,
      chain_id: data.chain_id || null,
      chain_code: data.chain_code || null,
      chain_name: data.chain_name || null,
      urn_label: data.urn_label || 'URN',
      urn_length: data.urn_length || 7,
      hidden_tabs: Array.isArray(data.hidden_tabs) ? data.hidden_tabs : [],
      tab_config: Array.isArray(data.tab_config) ? data.tab_config : [],
      branches: Array.isArray(data.branches) ? data.branches : [],
      staff_users: Array.isArray(data.staff_users) ? data.staff_users : [],
      dashboard: data.dashboard || null,
    });
    return data.role;
  };

  const updateTabConfig = useCallback(async (nextTabConfig) => {
    const nextHiddenTabs = nextTabConfig.filter((t) => t.hidden).map((t) => t.key);
    const res = await fetch(`${API}/branches?settings=true`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ tab_config: nextTabConfig, hidden_tabs: nextHiddenTabs }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update tab settings');
    }
    setAuth((prev) => ({ ...prev, tab_config: nextTabConfig, hidden_tabs: nextHiddenTabs }));
  }, []);

  const logout = async () => {
    clearAllCache();
    await fetch(`${API}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    setAuth({ role: null, chain_id: null, chain_code: null, chain_name: null, urn_label: 'URN', urn_length: 7, hidden_tabs: [], tab_config: [], branches: [], staff_users: [], dashboard: null });
  };

  return {
    role: auth.role,
    chainId: auth.chain_id,
    chainCode: auth.chain_code,
    chainName: auth.chain_name,
    urnLabel: auth.urn_label || 'URN',
    urnLength: auth.urn_length || 7,
    hiddenTabs: auth.hidden_tabs || [],
    tabConfig: auth.tab_config || [],
    initialBranches: auth.branches || [],
    initialStaffUsers: auth.staff_users || [],
    initialDashboard: auth.dashboard || null,
    isAdmin: auth.role === 'admin',
    isSuperAdmin: auth.role === 'super_admin',
    isAuthenticated: !!auth.role,
    loading,
    login,
    logout,
    updateTabConfig,
  };
}
