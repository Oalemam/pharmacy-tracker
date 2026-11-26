import { useState, useEffect, useCallback } from 'react';

const API = '/api';

export function useAuth() {
  const [auth, setAuth] = useState({ role: null, chain_id: null, chain_code: null, chain_name: null, urn_label: 'URN' });
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch(`${API}/auth/verify`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setAuth({
          role: data.role,
          chain_id: data.chain_id || null,
          chain_code: data.chain_code || null,
          chain_name: data.chain_name || null,
          urn_label: data.urn_label || 'URN',
        });
      } else {
        setAuth({ role: null, chain_id: null, chain_code: null, chain_name: null, urn_label: 'URN' });
      }
    } catch {
      setAuth({ role: null, chain_id: null, chain_code: null, chain_name: null, urn_label: 'URN' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async ({ chainCode, password, superAdmin = false }) => {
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
    setAuth({
      role: data.role,
      chain_id: data.chain_id || null,
      chain_code: data.chain_code || null,
      chain_name: data.chain_name || null,
      urn_label: data.urn_label || 'URN',
    });
    return data.role;
  };

  const logout = async () => {
    await fetch(`${API}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    setAuth({ role: null, chain_id: null, chain_code: null, chain_name: null, urn_label: 'URN' });
  };

  return {
    role: auth.role,
    chainId: auth.chain_id,
    chainCode: auth.chain_code,
    chainName: auth.chain_name,
    urnLabel: auth.urn_label || 'URN',
    isAdmin: auth.role === 'admin',
    isSuperAdmin: auth.role === 'super_admin',
    isAuthenticated: !!auth.role,
    loading,
    login,
    logout,
  };
}
