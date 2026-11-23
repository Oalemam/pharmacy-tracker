import { useState, useEffect, useCallback } from 'react';

const API = '/api';

export function useAuth() {
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch(`${API}/auth/verify`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setRole(data.role);
      } else {
        setRole(null);
      }
    } catch {
      setRole(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (password) => {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Login failed');
    }
    const data = await res.json();
    setRole(data.role);
    return data.role;
  };

  const logout = async () => {
    await fetch(`${API}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    setRole(null);
  };

  return {
    role,
    isAdmin: role === 'admin',
    isAuthenticated: !!role,
    loading,
    login,
    logout,
  };
}
