import { useState, useCallback } from 'react';

const API = '/api';

export function useBranches(isAdmin) {
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchId] = useState('');
  const [loading, setLoading] = useState(false);

  const refreshBranches = useCallback(async () => {
    setLoading(true);
    try {
      let res = await fetch(`${API}/branches`, { credentials: 'include' });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 600));
        res = await fetch(`${API}/branches`, { credentials: 'include' });
      }
      if (res.ok) {
        const data = await res.json();
        setBranches(data);
        setActiveBranchId((prev) => {
          if (prev === 'all' && isAdmin) return 'all';
          if (prev && data.some((b) => String(b.id) === String(prev))) return prev;
          return isAdmin ? 'all' : (data[0]?.id ? String(data[0].id) : '');
        });
      }
    } catch (err) {
      console.error('Branches fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  const addBranch = useCallback(async (name) => {
    const res = await fetch(`${API}/branches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to add branch');
    }
    await refreshBranches();
  }, [refreshBranches]);

  const deleteBranch = useCallback(async (id) => {
    const res = await fetch(`${API}/branches?id=${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete branch');
    }
    await refreshBranches();
  }, [refreshBranches]);

  return {
    branches,
    activeBranchId,
    setActiveBranchId,
    loading,
    refreshBranches,
    addBranch,
    deleteBranch,
  };
}
