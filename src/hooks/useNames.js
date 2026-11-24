import { useState, useCallback } from 'react';

const API = '/api';

export function useNames() {
  const [names, setNames] = useState([]);
  const [loading, setLoading] = useState(true);

  const refreshNames = useCallback(async () => {
    try {
      let res = await fetch(`${API}/names`, { credentials: 'include' });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 800));
        res = await fetch(`${API}/names`, { credentials: 'include' });
      }
      if (res.ok) {
        const data = await res.json();
        setNames(data);
      }
    } catch (err) {
      console.error('Names fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const addName = useCallback(async (name) => {
    const res = await fetch(`${API}/names`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to add username');
    }
    await refreshNames();
  }, [refreshNames]);

  const deleteName = useCallback(async (name) => {
    const res = await fetch(`${API}/names?name=${encodeURIComponent(name)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete username');
    }
    await refreshNames();
  }, [refreshNames]);

  // App.jsx triggers refreshNames() once isAuthenticated becomes true

  return { names, loading, refreshNames, addName, deleteName };
}
