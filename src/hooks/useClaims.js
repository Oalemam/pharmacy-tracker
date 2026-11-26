import { useState, useEffect, useCallback, useRef } from 'react';

const API = '/api';

export function useClaims(tab = 'pending', branchId = '') {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const isInitialRef = useRef(true);

  const fetchClaims = useCallback(async (params = {}, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams({ tab, ...params });
      if (branchId) searchParams.set('branch_id', branchId);
      const res = await fetch(`${API}/claims?${searchParams}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch claims');
      const data = await res.json();
      setClaims(data);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [tab, branchId]);

  useEffect(() => {
    if (!branchId) return;
    fetchClaims({}, false);
    isInitialRef.current = false;
  }, [fetchClaims, branchId]);

  const createClaim = async ({ urn, patient_name, is_high_cost, is_hdm, entry_date, created_by, initial_status, branch_id }) => {
    const res = await fetch(`${API}/claims`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ urn, patient_name, is_high_cost, is_hdm, entry_date, created_by, initial_status, branch_id: branch_id || branchId }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create claim');
    }
    const data = await res.json();
    fetchClaims({}, true); // silent background refresh
    return data;
  };

  const addStatus = async (claim_id, status_text, user_name) => {
    // Optimistic local update for instantaneous feeling
    const newEntry = {
      id: Date.now(),
      claim_id,
      status_text,
      user_name,
      created_at: new Date().toISOString(),
    };
    setClaims((prev) =>
      prev.map((c) => {
        if (c.id === claim_id) {
          return {
            ...c,
            status_latest: status_text,
            updated_at: new Date().toISOString(),
            status_entries: [newEntry, ...(c.status_entries || [])],
          };
        }
        return c;
      })
    );

    const res = await fetch(`${API}/status-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ claim_id, status_text, user_name }),
    });
    if (!res.ok) {
      fetchClaims({}, true);
      throw new Error('Failed to add status');
    }
  };

  const bulkAddStatus = async (claim_ids, status_text, user_name) => {
    const res = await fetch(`${API}/status-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ claim_ids, status_text, user_name, bulk: true }),
    });
    if (!res.ok) throw new Error('Failed to bulk update');
    fetchClaims({}, true);
  };

  const resolveClaim = async (id, user_name, comment = '') => {
    // Optimistic removal from pending tab
    setClaims((prev) => prev.filter((c) => c.id !== id));

    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resolved: true, user_name, comment }),
    });
    if (!res.ok) {
      fetchClaims({}, true);
      throw new Error('Failed to resolve');
    }
  };

  const unresolveClaim = async (id, user_name) => {
    // Optimistic removal from resolved tab
    setClaims((prev) => prev.filter((c) => c.id !== id));

    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resolved: false, user_name }),
    });
    if (!res.ok) {
      fetchClaims({}, true);
      throw new Error('Failed to un-resolve');
    }
  };

  const toggleHighCost = async (id, nextState) => {
    setClaims((prev) =>
      prev.map((c) => (c.id === id ? { ...c, is_high_cost: nextState } : c))
    );
    await fetch(`${API}/claims?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ is_high_cost: nextState }),
    });
  };

  const bulkResolve = async (ids, user_name) => {
    setClaims((prev) => prev.filter((c) => !ids.includes(c.id)));
    await Promise.all(
      ids.map((id) =>
        fetch(`${API}/claims?id=${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ resolved: true, user_name }),
        })
      )
    );
  };

  const deleteClaim = async (id) => {
    setClaims((prev) => prev.filter((c) => c.id !== id));
    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) {
      fetchClaims({}, true);
      throw new Error('Failed to delete');
    }
  };

  const updateEntryDate = async (id, entry_date) => {
    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ entry_date }),
    });
    if (!res.ok) throw new Error('Failed to update date');
    fetchClaims({}, true);
  };

  return {
    claims,
    loading,
    error,
    refresh: fetchClaims,
    createClaim,
    addStatus,
    bulkAddStatus,
    resolveClaim,
    unresolveClaim,
    toggleHighCost,
    bulkResolve,
    deleteClaim,
    updateEntryDate,
  };
}
