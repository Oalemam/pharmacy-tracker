import { useState, useEffect, useRef } from 'react';
import { formatDate } from '../utils/dateHelpers';

export default function GlobalURNSearch({ onSelectResult }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const ref = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (!query.trim()) { setResults([]); setOpen(false); return; }

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const [claimsRes, txRes] = await Promise.all([
          fetch(`/api/claims?tab=pending&urn=${encodeURIComponent(query)}&all_dates=true`, { credentials: 'include' }),
          fetch(`/api/transactions?urn=${encodeURIComponent(query)}&all_dates=true`, { credentials: 'include' }),
        ]);

        const claims = await claimsRes.json();
        const transactions = await txRes.json();

        const resolvedRes = await fetch(`/api/claims?tab=resolved&urn=${encodeURIComponent(query)}&all_dates=true`, { credentials: 'include' });
        const resolved = await resolvedRes.json();

        const grouped = [];

        (claims || []).forEach((c) => {
          const isStale = new Date() - new Date(c.updated_at) > 48 * 60 * 60 * 1000;
          grouped.push({
            tab: isStale ? 'not-actioned' : 'pending',
            indicator: isStale ? 'bg-rose-500' : 'bg-amber-500',
            label: isStale ? 'Not Actioned' : 'Pending',
            urn: c.urn,
            patient: c.patient_name,
            is_high_cost: c.is_high_cost,
            detail: `${c.patient_name ? c.patient_name + ' — ' : ''}Updated ${formatDate(c.updated_at)} by ${c.created_by}`,
          });
        });

        (resolved || []).forEach((c) => {
          grouped.push({
            tab: 'resolved',
            indicator: 'bg-emerald-500',
            label: 'Resolved',
            urn: c.urn,
            patient: c.patient_name,
            is_high_cost: c.is_high_cost,
            detail: `${c.patient_name ? c.patient_name + ' — ' : ''}Resolved ${formatDate(c.updated_at)} by ${c.created_by}`,
          });
        });

        (transactions || []).forEach((t) => {
          grouped.push({
            tab: 'transactions',
            indicator: 'bg-teal-500',
            label: 'Transaction',
            urn: t.urn,
            detail: `${t.first_name} — Added ${formatDate(t.created_at)} by ${t.created_by}`,
          });
        });

        setResults(grouped);
        setOpen(grouped.length > 0);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timerRef.current);
  }, [query]);

  const handleSelect = (result) => {
    onSelectResult?.(result);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value.replace(/[^0-9]/g, ''))}
          placeholder="Lookup URN across all claim registers..."
          className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-[#18282E] border border-slate-300 dark:border-[#2D3E44] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-xl text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500 transition shadow-xs"
        />
        {loading && (
          <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
            <div className="w-3.5 h-3.5 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {open && results.length > 0 && (
        <div className="absolute z-40 mt-1.5 w-full bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-xl shadow-2xl py-1.5 max-h-72 overflow-y-auto">
          {results.map((r, i) => (
            <button
              key={i}
              onClick={() => handleSelect(r)}
              className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-[#22353D] transition flex items-center justify-between cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className={`w-2 h-2 rounded-full ${r.indicator}`} />
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">{r.urn}</span>
                <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">[{r.label}]</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">{r.detail}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
