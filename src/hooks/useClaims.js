import { useState, useEffect, useCallback } from 'react';

const API = '/api';

export function useClaims(tab = 'pending') {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchClaims = useCallback(async (params = {}) => {
    setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams({ tab, ...params });
      const res = await fetch(`${API}/claims?${searchParams}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch claims');
      const data = await res.json();
      setClaims(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    fetchClaims();
  }, [fetchClaims]);

  const createClaim = async ({ urn, entry_date, created_by, initial_status }) => {
    const res = await fetch(`${API}/claims`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ urn, entry_date, created_by, initial_status }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create claim');
    }
    const data = await res.json();
    await fetchClaims();
    return data;
  };

  const addStatus = async (claim_id, status_text, user_name) => {
    const res = await fetch(`${API}/status-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ claim_id, status_text, user_name }),
    });
    if (!res.ok) throw new Error('Failed to add status');
    await fetchClaims();
  };

  const bulkAddStatus = async (claim_ids, status_text, user_name) => {
    const res = await fetch(`${API}/status-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ claim_ids, status_text, user_name, bulk: true }),
    });
    if (!res.ok) throw new Error('Failed to bulk update');
    await fetchClaims();
  };

  const resolveClaim = async (id, user_name) => {
    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resolved: true, user_name }),
    });
    if (!res.ok) throw new Error('Failed to resolve');
    await fetchClaims();
  };

  const unresolveClaim = async (id, user_name) => {
    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resolved: false, user_name }),
    });
    if (!res.ok) throw new Error('Failed to un-resolve');
    await fetchClaims();
  };

  const bulkResolve = async (ids, user_name) => {
    await Promise.all(ids.map((id) => resolveClaim(id, user_name)));
  };

  const deleteClaim = async (id) => {
    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to delete');
    await fetchClaims();
  };

  const updateEntryDate = async (id, entry_date) => {
    const res = await fetch(`${API}/claims?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ entry_date }),
    });
    if (!res.ok) throw new Error('Failed to update date');
    await fetchClaims();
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
    bulkResolve,
    deleteClaim,
    updateEntryDate,
  };
}
