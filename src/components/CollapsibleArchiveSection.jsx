import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { exportToExcel } from '../utils/exportExcel';
import { todayDateString } from '../utils/dateHelpers';
import { getMentionQuery, normalizeSearchValue } from '../utils/searchHelpers';

/**
 * Collapsible archive viewer with search filtering and Excel export for tabs that move completed items to an archive table.
 */
export default function CollapsibleArchiveSection({
  title,
  buttonLabel = 'Show Archive',
  endpoint,
  columns,
  exportFilenamePrefix,
  refreshTrigger = 0,
  searchText = '',
  forceOpenKey = null,
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const lastFetchKeyRef = useRef('');

  const fetchKey = `${endpoint}::${refreshTrigger}`;

  const fetchArchive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(endpoint, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load archive');
      setRows(await res.json());
      setHasLoaded(true);
      lastFetchKeyRef.current = fetchKey;
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [endpoint, fetchKey]);

  useEffect(() => {
    if (forceOpenKey) {
      setOpen(true);
    }
  }, [forceOpenKey]);

  useEffect(() => {
    if (open && lastFetchKeyRef.current !== fetchKey) {
      fetchArchive();
    }
  }, [open, fetchKey, fetchArchive]);

  // Lazily fetch archive once when user searches so archive matches are included right away
  useEffect(() => {
    const trimmed = searchText.trim();
    if (!trimmed || lastFetchKeyRef.current === fetchKey) return;
    const timer = setTimeout(() => {
      fetchArchive();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, fetchKey, fetchArchive]);

  const filteredRows = useMemo(() => {
    const nq = normalizeSearchValue(searchText);
    if (!nq) return rows;

    const mention = getMentionQuery(searchText);
    if (mention !== null) {
      return rows.filter((r) => {
        if (!mention) return true;
        const userFields = [r.created_by, r.claimed_by, r.acknowledged_by, r.completed_by, r.done_by, r.closed_by];
        return userFields.some((u) => normalizeSearchValue(u).includes(mention));
      });
    }

    return rows.filter((r) => {
      const colMatch = columns.some((c) => {
        const val = c.accessor ? c.accessor(r) : r[c.key];
        return normalizeSearchValue(val).includes(nq);
      });
      if (colMatch) return true;
      return Object.values(r).some(
        (v) => (typeof v === 'string' || typeof v === 'number') && normalizeSearchValue(v).includes(nq)
      );
    });
  }, [rows, searchText, columns]);

  const isSearching = Boolean(searchText.trim());

  const handleExport = () => {
    const exportCols = columns.map((c) => ({
      header: c.header,
      accessor: c.accessor || ((r) => r[c.key] ?? ''),
    }));
    exportToExcel(filteredRows, exportCols, `${exportFilenamePrefix}_${todayDateString()}.xlsx`);
  };

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] text-slate-600 dark:text-slate-300 hover:border-teal-500/50 hover:text-teal-600 dark:hover:text-[#00C7B7] transition cursor-pointer flex items-center gap-2 shadow-xs"
        >
          <span>{open ? `Hide ${buttonLabel}` : `Show ${buttonLabel}`}</span>
          {isSearching && hasLoaded && (
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
              filteredRows.length > 0
                ? 'bg-teal-500/15 text-teal-600 dark:text-[#00C7B7]'
                : 'bg-slate-100 dark:bg-[#0E1E25] text-slate-400'
            }`}>
              {filteredRows.length} match{filteredRows.length === 1 ? '' : 'es'}
            </span>
          )}
          <span className="text-[10px]">{open ? '▴' : '▾'}</span>
        </button>

        {open && filteredRows.length > 0 && (
          <button
            type="button"
            onClick={handleExport}
            className="px-3 py-2 text-xs font-medium border border-slate-300 dark:border-[#2D3E44] rounded-lg bg-white dark:bg-[#18282E] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#22353D] transition cursor-pointer flex items-center gap-1.5"
          >
            <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Export Archive Excel</span>
          </button>
        )}
      </div>

      {open && (
        <div className="mt-3 bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {title} ({isSearching ? `${filteredRows.length} of ${rows.length}` : rows.length})
            </span>
            <span className="text-[10px] text-slate-400">Auto-cleaned after 30 days</span>
          </div>

          {loading ? (
            <div className="text-center py-8 text-slate-400 text-xs">Loading archive...</div>
          ) : error ? (
            <div className="text-center py-8 text-rose-500 text-xs">{error}</div>
          ) : filteredRows.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs">
              {isSearching ? 'No archived entries match your search' : 'No archived entries'}
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25]/30 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                      {columns.map((col) => (
                        <th key={col.key} className={`py-2.5 px-4 ${col.mono ? 'font-mono' : ''}`}>
                          {col.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                    {filteredRows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                        {columns.map((col) => (
                          <td
                            key={col.key}
                            className={`py-2.5 px-4 ${col.mono ? 'font-mono text-slate-500 dark:text-slate-400' : 'text-slate-600 dark:text-slate-300'}`}
                          >
                            {col.render ? col.render(r) : (r[col.key] || '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                {filteredRows.map((r) => (
                  <div key={r.id} className="p-4 space-y-1 text-xs">
                    {columns.map((col) => (
                      <div key={col.key} className="flex justify-between gap-2">
                        <span className="text-slate-400">{col.header}:</span>
                        <span className={col.mono ? 'font-mono text-slate-600 dark:text-slate-300' : 'text-slate-700 dark:text-slate-200 text-right'}>
                          {col.render ? col.render(r) : (r[col.key] || '—')}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
