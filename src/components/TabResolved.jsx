import { useState, useMemo } from 'react';
import { useClaims } from '../hooks/useClaims';
import StatusLogCell from './StatusLogCell';
import SearchFilterBar from './SearchFilterBar';
import ExportExcelButton from './ExportExcelButton';
import ConfirmActionModal from './ConfirmActionModal';
import { formatDate } from '../utils/dateHelpers';
import { exportClaimsToExcel } from '../utils/exportExcel';
import { getMentionQuery, matchesNormalizedSearch, normalizeSearchValue } from '../utils/searchHelpers';
import { useUrnLabel } from '../hooks/useUrnLabel';
import {
  DEFAULT_CLAIM_FILTERS,
  claimMatchesFilter,
  getClaimActiveFilters,
  getFilterColorStyle,
} from '../utils/claimFilters';

export default function TabResolved({ role, names, branchId = '', isAllBranches = false, claimFilters = DEFAULT_CLAIM_FILTERS, initialSearch = null, onOpenHistory, onDataChange }) {
  const urnLabel = useUrnLabel();
  const { claims, loading, addStatus, unresolveClaim, deleteClaim } = useClaims('resolved', branchId);

  const [unresolveModal, setUnresolveModal] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [filterCriteria, setFilterCriteria] = useState({});

  const filteredClaims = useMemo(() => {
    let result = claims;
    if (Array.isArray(filterCriteria.selectedFilters) && filterCriteria.selectedFilters.length > 0) {
      result = result.filter((c) =>
        filterCriteria.selectedFilters.some((key) => claimMatchesFilter(c, key))
      );
    } else {
      if (filterCriteria.highCostOnly) {
        result = result.filter((c) => c.is_high_cost);
      }
      if (filterCriteria.hdmOnly) {
        result = result.filter((c) => c.is_hdm);
      }
    }
    if (searchText) {
      const mention = getMentionQuery(searchText);
      if (mention !== null) {
        result = result.filter(
          (c) =>
            !mention ||
            normalizeSearchValue(c.created_by).includes(mention) ||
            (c.status_entries || []).some((e) => normalizeSearchValue(e.user_name).includes(mention))
        );
      } else {
        result = result.filter((c) =>
          matchesNormalizedSearch(searchText, [c.urn, c.patient_name, c.status_latest, c.created_by])
        );
      }
    }
    return result;
  }, [claims, searchText, filterCriteria]);

  const handleUnresolve = async (userName) => {
    if (!unresolveModal) return;
    try {
      await unresolveClaim(unresolveModal.id, userName);
      setUnresolveModal(null);
      onDataChange?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddStatus = async (claimId, text, name) => {
    await addStatus(claimId, text, name);
    onDataChange?.();
  };

  const handleExport = async (from, to) => {
    const res = await fetch(`/api/claims?tab=resolved&from=${from}&to=${to}&all_dates=true`, { credentials: 'include' });
    const data = await res.json();
    exportClaimsToExcel(data, from, to, 'Resolved', urnLabel);
  };

  return (
    <div className="space-y-4">
      <SearchFilterBar onSearch={setSearchText} onFilter={setFilterCriteria} tabName="Resolved" showHighCostFilter={true} claimFilters={claimFilters} names={names} externalSearch={initialSearch}>
        <ExportExcelButton onExport={handleExport} tabName="Resolved" />
      </SearchFilterBar>

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">Loading records...</div>
      ) : filteredClaims.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-[#2D3E44] rounded-2xl">
          No resolved claims in this period
        </div>
      ) : (
        <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-xs">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 w-36 font-mono">{urnLabel} & Patient</th>
                  <th className="py-3 px-4">Status & History</th>
                  <th className="py-3 px-4 w-28">Date</th>
                  <th className="py-3 px-3 w-24 text-center">Class</th>
                  <th className="py-3 px-4 w-32 text-center">Action</th>
                  {role === 'admin' && <th className="py-3 px-3 w-12"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                {filteredClaims.map((claim) => (
                  <tr key={claim.id} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                    <td className="py-3 px-4 align-top">
                      <div className="space-y-0.5">
                        <button onClick={() => onOpenHistory?.(claim.urn)} className="font-mono text-xs font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer block">
                          {claim.urn}
                        </button>
                        {claim.patient_name && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            {claim.patient_name}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <StatusLogCell claimId={claim.id} statusEntries={claim.status_entries || []} onAddStatus={handleAddStatus} names={names} />
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {formatDate(claim.entry_date)}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-top text-center whitespace-nowrap">
                      <div className="flex flex-col items-center gap-1">
                        {(() => {
                          const active = getClaimActiveFilters(claim, claimFilters);
                          if (active.length === 0) {
                            return (
                              <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                                Standard
                              </span>
                            );
                          }
                          return active.map((f) => {
                            const style = getFilterColorStyle(f.color);
                            return (
                              <span
                                key={f.key}
                                className={`inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${style.badge}`}
                              >
                                {f.label}
                              </span>
                            );
                          });
                        })()}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-center whitespace-nowrap">
                      <button onClick={() => setUnresolveModal(claim)} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 border border-amber-500/30 transition cursor-pointer">
                        Reopen
                      </button>
                    </td>
                    {role === 'admin' && (
                      <td className="py-3 px-3 align-top text-center">
                        <button onClick={async () => { if (confirm('Delete permanently?')) { await deleteClaim(claim.id); onDataChange?.(); } }} className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
            {filteredClaims.map((claim) => (
              <div key={claim.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="space-y-0.5">
                    <button onClick={() => onOpenHistory?.(claim.urn)} className="font-mono text-sm font-bold text-teal-600 dark:text-[#00C7B7] hover:underline block">
                      {urnLabel}: {claim.urn}
                    </button>
                    {claim.patient_name && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        {claim.patient_name}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {getClaimActiveFilters(claim, claimFilters).map((f) => {
                      const style = getFilterColorStyle(f.color);
                      return (
                        <span
                          key={f.key}
                          className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${style.badge}`}
                        >
                          {f.label}
                        </span>
                      );
                    })}
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{formatDate(claim.entry_date)}</span>
                  </div>
                </div>
                <StatusLogCell claimId={claim.id} statusEntries={claim.status_entries || []} onAddStatus={handleAddStatus} names={names} />
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#2D3E44]/40">
                  <button onClick={() => setUnresolveModal(claim)} className="px-3 py-1 text-xs font-semibold rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    Reopen
                  </button>
                  {role === 'admin' && (
                    <button onClick={async () => { if (confirm('Delete?')) { await deleteClaim(claim.id); onDataChange?.(); } }} className="ml-auto text-slate-400 hover:text-rose-500 p-1">
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={!!unresolveModal}
        onClose={() => setUnresolveModal(null)}
        onConfirm={handleUnresolve}
        title="Reopen Claim"
        message={`Move ${urnLabel} ${unresolveModal?.urn} back to Pending register?`}
        requireName
        names={names}
      />
    </div>
  );
}
