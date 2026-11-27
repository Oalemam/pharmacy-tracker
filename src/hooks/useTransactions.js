import { useState, useEffect, useCallback } from 'react';
import { getCached, setCached } from '../utils/dataCache';

const API = '/api';

export function useTransactions(branchId = '') {
  const cacheKey = branchId ? `transactions:${branchId}` : null;
  const [transactions, setTransactions] = useState(() => {
    if (!cacheKey) return [];
    return getCached(cacheKey, 45000)?.data || [];
  });
  const [loading, setLoading] = useState(() => {
    if (!cacheKey) return true;
    return !getCached(cacheKey, 45000);
  });
  const [error, setError] = useState(null);

  const fetchTransactions = useCallback(async (params = {}, force = false) => {
    if (!branchId) return;
    const key = `transactions:${branchId}`;
    const hasParams = Object.keys(params).length > 0;
    const cached = !force && !hasParams ? getCached(key, 45000) : null;

    if (cached) {
      setTransactions(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    } else {
      setLoading(true);
    }

    setError(null);
    try {
      const searchParams = new URLSearchParams(params);
      searchParams.set('branch_id', branchId);
      const res = await fetch(`${API}/transactions?${searchParams}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch transactions');
      const data = await res.json();
      setTransactions(data);
      if (!hasParams) setCached(key, data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    if (!branchId) return;
    fetchTransactions();
  }, [fetchTransactions, branchId]);

  const createTransaction = async ({ urn, first_name, description, created_by, branch_id }) => {
    const res = await fetch(`${API}/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ urn, first_name, description, created_by, branch_id: branch_id || branchId }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create transaction');
    }
    const created = await res.json();
    const enriched = { ...created, updates: [] };
    setTransactions((prev) => {
      const next = [enriched, ...prev];
      if (cacheKey) setCached(cacheKey, next);
      return next;
    });
  };

  const updateTransaction = async (id, data) => {
    const res = await fetch(`${API}/transactions?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to update');
    await fetchTransactions();
  };

  const deleteTransaction = async (id) => {
    const res = await fetch(`${API}/transactions?id=${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to delete');
    await fetchTransactions();
  };

  const addTransactionUpdate = async (transaction_id, update_text, user_name) => {
    const res = await fetch(`${API}/transaction-updates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ transaction_id, update_text, user_name }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to add update');
    }
    const newUpdate = await res.json();

    // Optimistic: append update locally without full refetch
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === transaction_id
          ? { ...tx, updates: [...(tx.updates || []), newUpdate] }
          : tx
      )
    );
  };

  const closeTransaction = async (id, closed_by, closed_note) => {
    const res = await fetch(`${API}/transactions?id=${id}&action=close`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ closed_by, closed_note }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to close transaction');
    }
    await fetchTransactions({}, true);
  };

  const reopenTransaction = async (id, reopened_by) => {
    const res = await fetch(`${API}/transactions?id=${id}&action=reopen`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reopened_by }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to reopen transaction');
    }
    await fetchTransactions({}, true);
  };

  return {
    transactions,
    loading,
    error,
    refresh: fetchTransactions,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    addTransactionUpdate,
    closeTransaction,
    reopenTransaction,
  };
}
