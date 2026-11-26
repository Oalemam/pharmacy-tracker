import { useState, useEffect, useRef } from 'react';
import { formatDate } from '../utils/dateHelpers';
import { useUrnLabel } from '../hooks/useUrnLabel';

const PANEL_COLORS = {
  'Pending Claims': 'bg-amber-500',
  'Resolved': 'bg-emerald-500',
  'Status Update': 'bg-teal-500',
  'Transactions': 'bg-teal-500',
  'Transaction Update': 'bg-teal-400',
  'Pending Stocks': 'bg-sky-500',
  'Cancelled Deliveries': 'bg-orange-500',
  'Early Refills': 'bg-violet-500',
  'Branch Transfers': 'bg-indigo-500',
};

export default function GlobalURNSearch({ onSelectResult, names = [], branchId = '' }) {
  const urnLabel = useUrnLabel();
  const [mode, setMode] = useState('urn'); // 'urn' | 'user'

  // URN mode state
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // User mode state
  const [selectedUser, setSelectedUser] = useState('');
  const [userResults, setUserResults] = useState(null); // { user, summary, results }
  const [userLoading, setUserLoading] = useState(false);

  const ref = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // URN search effect
  useEffect(() => {
    if (mode !== 'urn') return;
    if (!query.trim()) { setResults([]); setOpen(false); return; }

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const bParam = branchId ? `&branch_id=${encodeURIComponent(branchId)}` : '';
        const [claimsRes, txRes, resolvedRes] = await Promise.all([
          fetch(`/api/claims?tab=pending&urn=${encodeURIComponent(query)}&all_dates=true${bParam}`, { credentials: 'include' }),
          fetch(`/api/transactions?urn=${encodeURIComponent(query)}&all_dates=true${bParam}`, { credentials: 'include' }),
          fetch(`/api/claims?tab=resolved&urn=${encodeURIComponent(query)}&all_dates=true${bParam}`, { credentials: 'include' }),
        ]);

        const claims = await claimsRes.json();
        const transactions = await txRes.json();
        const resolved = await resolvedRes.json();

        const grouped = [];

        (claims || []).forEach((c) => {
          const isStale = new Date() - new Date(c.updated_at) > 48 * 60 * 60 * 1000;
          grouped.push({
            tab: isStale ? 'not-actioned' : 'pending',
            indicator: isStale ? 'bg-rose-500' : 'bg-amber-500',
            label: isStale ? 'Not Actioned' : 'Pending',
            urn: c.urn,
            branch_name: c.branch_name,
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
            branch_name: c.branch_name,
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
            branch_name: t.branch_name,
            detail: `${t.first_name} — Added ${formatDate(t.created_at)} by ${t.created_at ? t.created_by : ''}`,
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
  }, [query, mode]);

  const handleUserSelect = async (user) => {
    setSelectedUser(user);
    if (!user) { setUserResults(null); setOpen(false); return; }
    setUserLoading(true);
    setOpen(true);
    try {
      const bParam = branchId ? `&branch_id=${encodeURIComponent(branchId)}` : '';
      const res = await fetch(`/api/user-search?user=${encodeURIComponent(user)}${bParam}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed');
      setUserResults(await res.json());
    } catch {
      setUserResults(null);
    } finally {
      setUserLoading(false);
    }
  };

  const handleSelect = (result) => {
    onSelectResult?.(result);
    setOpen(false);
    setQuery('');
    setSelectedUser('');
    setUserResults(null);
  };

  const switchMode = (m) => {
    setMode(m);
    setQuery('');
    setSelectedUser('');
    setResults([]);
    setUserResults(null);
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <div className="flex items-center gap-2">
        {/* Mode toggle pills */}
        <div className="flex items-center rounded-lg border border-slate-200 dark:border-[#2D3E44] overflow-hidden shrink-0">
          <button
            onClick={() => switchMode('urn')}
            className={`px-3 py-2 text-[11px] font-semibold transition cursor-pointer ${mode === 'urn' ? 'bg-teal-500 text-white' : 'bg-white dark:bg-[#18282E] text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#22353D]'}`}
          >
            {urnLabel}
          </button>
          <button
            onClick={() => switchMode('user')}
            className={`px-3 py-2 text-[11px] font-semibold transition cursor-pointer ${mode === 'user' ? 'bg-teal-500 text-white' : 'bg-white dark:bg-[#18282E] text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#22353D]'}`}
          >
            By User
          </button>
        </div>

        {/* Input area */}
        <div className="relative flex-1">
          {mode === 'urn' ? (
            <>
              <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder={`Lookup ${urnLabel} across all claim registers...`}
                className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-[#18282E] border border-slate-300 dark:border-[#2D3E44] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-xl text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500 transition shadow-xs"
              />
            </>
          ) : (
            <select
              value={selectedUser}
              onChange={(e) => handleUserSelect(e.target.value)}
              className="w-full py-2.5 px-3 bg-white dark:bg-[#18282E] border border-slate-300 dark:border-[#2D3E44] text-slate-900 dark:text-slate-100 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 transition shadow-xs cursor-pointer"
            >
              <option value="">Search activity by user...</option>
              {names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          )}
          {(loading || userLoading) && (
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
              <div className="w-3.5 h-3.5 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>
      </div>

      {/* Dropdown panel */}
      {open && (
        <div className="absolute z-40 mt-1.5 left-0 right-0 bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-xl shadow-2xl py-1.5 max-h-80 overflow-y-auto">
          {/* URN results */}
          {mode === 'urn' && results.map((r, i) => (
            <button
              key={i}
              onClick={() => handleSelect(r)}
              className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-[#22353D] transition flex items-center justify-between cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className={`w-2 h-2 rounded-full ${r.indicator}`} />
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">{r.urn}</span>
                <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">[{r.label}]</span>
                {r.branch_name && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#0E1E25] text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-[#2D3E44]">
                    {r.branch_name}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">{r.detail}</div>
            </button>
          ))}

          {/* User results */}
          {mode === 'user' && userResults && (
            <>
              {/* Summary strip */}
              <div className="px-4 py-2 border-b border-slate-100 dark:border-[#2D3E44]/60 flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">{userResults.user}</span>
                <span>{userResults.summary.claims_created} claims</span>
                <span>·</span>
                <span>{userResults.summary.claims_resolved} resolved</span>
                <span>·</span>
                <span>{userResults.summary.status_updates} updates</span>
                <span>·</span>
                <span>{userResults.summary.transactions_created} transactions</span>
              </div>
              {userResults.results.length === 0 ? (
                <div className="px-4 py-4 text-xs text-slate-400 text-center">No activity found for {userResults.user}</div>
              ) : (
                userResults.results.slice(0, 50).map((r, i) => (
                  <button
                    key={i}
                    onClick={() => handleSelect(r)}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-[#22353D] transition flex items-start gap-2.5 cursor-pointer"
                  >
                    <span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${PANEL_COLORS[r.panel] || 'bg-slate-400'}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">[{r.panel}]</span>
                        {r.branch_name && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#0E1E25] text-slate-500 dark:text-slate-400">
                            {r.branch_name}
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-slate-500 capitalize">{r.type}</span>
                        {r.urn && <span className="font-mono text-xs font-bold text-teal-600 dark:text-[#00C7B7]">{r.urn}</span>}
                        {r.patient && <span className="text-xs text-slate-600 dark:text-slate-300">{r.patient}</span>}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{r.detail}</div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{formatDate(r.date)}</span>
                  </button>
                ))
              )}
            </>
          )}

          {mode === 'user' && userLoading && (
            <div className="px-4 py-4 text-xs text-slate-400 text-center">Searching activity...</div>
          )}
        </div>
      )}
    </div>
  );
}
