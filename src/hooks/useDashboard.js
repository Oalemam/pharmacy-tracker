import { useState, useCallback, useEffect, useRef } from 'react';
import { getCached, setCached } from '../utils/dataCache';

const API = '/api';
const EMPTY_STATS = {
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
};

export function useDashboard(activeBranchId = '', initialDashboard = null) {
  const [stats, setStats] = useState(() => initialDashboard || EMPTY_STATS);
  const [loading, setLoading] = useState(!initialDashboard);
  const [loadError, setLoadError] = useState(false);
  const bootstrappedRef = useRef(false);

  useEffect(() => {
    if (initialDashboard && !bootstrappedRef.current) {
      bootstrappedRef.current = true;
      setStats(initialDashboard);
      setLoading(false);
      if (activeBranchId) {
        setCached(`dashboard:${activeBranchId}`, initialDashboard);
      }
    }
  }, [initialDashboard, activeBranchId]);

  const refresh = useCallback(async (branchOverride, force = false) => {
    setLoadError(false);
    const branchId = branchOverride !== undefined ? branchOverride : activeBranchId;
    if (!branchId) return;

    const cacheKey = `dashboard:${branchId}`;
    const cached = !force ? getCached(cacheKey, 20000) : null;
    if (cached) {
      setStats(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    }

    const sp = new URLSearchParams();
    sp.set('branch_id', branchId);

    try {
      let res = await fetch(`${API}/dashboard?${sp}`, { credentials: 'include' });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 800));
        res = await fetch(`${API}/dashboard?${sp}`, { credentials: 'include' });
      }
      if (res.ok) {
        const data = await res.json();
        setStats(data);
        setCached(cacheKey, data);
      } else if (!cached) {
        setLoadError(true);
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err);
      if (!cached) setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  return { ...stats, loading, loadError, refresh };
}
