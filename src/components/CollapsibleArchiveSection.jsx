import { useState, useEffect, useCallback } from 'react';
import { exportToExcel } from '../utils/exportExcel';
import { todayDateString } from '../utils/dateHelpers';

/**
 * Collapsible archive viewer with Excel export for tabs that move completed items to an archive table.
 */
export default function CollapsibleArchiveSection({
  title,
  buttonLabel = 'Show Archive',
  endpoint,
  columns,
  exportFilenamePrefix,
  refreshTrigger = 0,
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchArchive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(endpoint, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load archive');
      setRows(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    if (open) {
      fetchArchive();
    }
  }, [open, refreshTrigger, fetchArchive]);

  const handleExport = () => {
    const exportCols = columns.map((c) => ({
      header: c.header,
      accessor: c.accessor || ((r) => r[c.key] ?? ''),
    }));
    exportToExcel(rows, exportCols, `${exportFilenamePrefix}_${todayDateString()}.xlsx`);
  };

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] text-slate-600 dark:text-slate-300 hover:border-teal-500/50 hover:text-teal-600 dark:hover:text-[#00C7B7] transition cursor-pointer flex items-center gap-2 shadow-xs"
        >
          <span>{open ? `Hide ${buttonLabel}` : `Show ${buttonLabel}`}</span>
          <span className="text-[10px]">{open ? '▴' : '▾'}</span>
        </button>

        {open && rows.length > 0 && (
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
              {title} ({rows.length})
            </span>
            <span className="text-[10px] text-slate-400">Auto-cleaned after 30 days</span>
          </div>

          {loading ? (
            <div className="text-center py-8 text-slate-400 text-xs">Loading archive...</div>
          ) : error ? (
            <div className="text-center py-8 text-rose-500 text-xs">{error}</div>
          ) : rows.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs">No archived entries</div>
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
                    {rows.map((r) => (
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
                {rows.map((r) => (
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
