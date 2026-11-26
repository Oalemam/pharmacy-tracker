import { useState, useEffect, useCallback } from 'react';

const API = '/api';

export function useTransactions(branchId = '') {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchTransactions = useCallback(async (params = {}) => {
    setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams(params);
      if (branchId) searchParams.set('branch_id', branchId);
      const res = await fetch(`${API}/transactions?${searchParams}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to fetch transactions');
      const data = await res.json();
      setTransactions(data);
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
    await fetchTransactions();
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

  return {
    transactions,
    loading,
    error,
    refresh: fetchTransactions,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    addTransactionUpdate,
  };
}
