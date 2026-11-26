import { useState, useCallback } from 'react';

const API = '/api';

export function useDashboard(activeBranchId = '') {
  const [stats, setStats] = useState({
    pending_count: 0,
    not_actioned_count: 0,
    resolved_today_count: 0,
    transactions_today_count: 0,
    pending_stocks_count: 0,
    pending_stocks_available_count: 0,
    cancelled_deliveries_count: 0,
    early_refills_count: 0,
    early_refills_due_count: 0,
    branch_medications_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const refresh = useCallback(async (branchOverride) => {
    setLoadError(false);
    const branchId = branchOverride !== undefined ? branchOverride : activeBranchId;
    const sp = new URLSearchParams();
    if (branchId) sp.set('branch_id', branchId);
    const qs = sp.toString() ? `?${sp.toString()}` : '';

    try {
      let res = await fetch(`${API}/dashboard${qs}`, { credentials: 'include' });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 800));
        res = await fetch(`${API}/dashboard${qs}`, { credentials: 'include' });
      }
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      } else {
        setLoadError(true);
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  return { ...stats, loading, loadError, refresh };
}
