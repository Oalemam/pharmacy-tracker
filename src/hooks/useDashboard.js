import { useState, useCallback } from 'react';

const API = '/api';

export function useDashboard() {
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

  const refresh = useCallback(async () => {
    setLoadError(false);
    try {
      let res = await fetch(`${API}/dashboard`, { credentials: 'include' });

      // Retry once after 800ms if first attempt fails (auth cookie timing)
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 800));
        res = await fetch(`${API}/dashboard`, { credentials: 'include' });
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
  }, []);

  // No auto-fire useEffect here — App.jsx fires refresh() when isAuthenticated=true

  return { ...stats, loading, loadError, refresh };
}
