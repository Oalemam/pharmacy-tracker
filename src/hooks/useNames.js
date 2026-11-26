import { useState, useCallback, useEffect } from 'react';

const API = '/api';

export function useNames(initialStaffUsers = []) {
  const [staffUsers, setStaffUsers] = useState(initialStaffUsers);
  const [loading, setLoading] = useState(false);

  // Sync from bootstrap auth payload without extra HTTP call
  useEffect(() => {
    if (initialStaffUsers.length > 0) {
      setStaffUsers(initialStaffUsers);
    }
  }, [initialStaffUsers]);

  const refreshNames = useCallback(async () => {
    try {
      let res = await fetch(`${API}/names?detailed=true`, { credentials: 'include' });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 800));
        res = await fetch(`${API}/names?detailed=true`, { credentials: 'include' });
      }
      if (res.ok) {
        const data = await res.json();
        setStaffUsers(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Names fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const names = staffUsers.map((s) => (typeof s === 'string' ? s : s.name));

  const getNamesForBranch = useCallback(
    (branchId) => {
      if (!branchId || branchId === 'all') return names;
      const bNum = Number(branchId);
      return staffUsers
        .filter((s) => !Array.isArray(s.branch_ids) || s.branch_ids.length === 0 || s.branch_ids.map(Number).includes(bNum))
        .map((s) => s.name);
    },
    [staffUsers, names]
  );

  const addName = useCallback(async (name, branch_ids = []) => {
    const res = await fetch(`${API}/names`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name, branch_ids }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to add username');
    }
    await refreshNames();
  }, [refreshNames]);

  const updateNameBranches = useCallback(async (name, branch_ids) => {
    const res = await fetch(`${API}/names`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name, branch_ids }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to update branch assignments');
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

  return { names, staffUsers, loading, refreshNames, getNamesForBranch, addName, updateNameBranches, deleteName };
}
