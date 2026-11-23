import { useState, useEffect, useCallback } from 'react';

const API = '/api';

export function useNames() {
  const [names, setNames] = useState([]);

  const refreshNames = useCallback(async () => {
    try {
      const res = await fetch(`${API}/names`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setNames(data);
      }
    } catch (err) {
      console.error('Names fetch error:', err);
    }
  }, []);

  useEffect(() => {
    refreshNames();
  }, [refreshNames]);

  return { names, refreshNames };
}
