import { useState, useEffect, useCallback } from 'react';

const API = '/api';

export function useDashboard() {
  const [stats, setStats] = useState({
    pending_count: 0,
    not_actioned_count: 0,
    resolved_today_count: 0,
    transactions_today_count: 0,
  });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${API}/dashboard`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { ...stats, loading, refresh };
}
