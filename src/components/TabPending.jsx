import { useState, useMemo, useRef, useEffect } from 'react';
import { useClaims } from '../hooks/useClaims';
import StatusLogCell from './StatusLogCell';
import SearchFilterBar from './SearchFilterBar';
import ExportExcelButton from './ExportExcelButton';
import NameAutocomplete from './NameAutocomplete';
import QuickStatusPresets from './QuickStatusPresets';
import DuplicateURNWarning from './DuplicateURNWarning';
import ConfirmActionModal from './ConfirmActionModal';
import { formatDate, getRowColorClass, todayDateString } from '../utils/dateHelpers';
import { exportClaimsToExcel } from '../utils/exportExcel';
import { getMentionQuery, matchesNormalizedSearch, normalizeSearchValue } from '../utils/searchHelpers';
import { useUrnLabel, useUrnLength } from '../hooks/useUrnLabel';
import {
  DEFAULT_CLAIM_FILTERS,
  claimMatchesFilter,
  getClaimActiveFilters,
  getFilterColorStyle,
} from '../utils/claimFilters';

export default function TabPending({
  role,
  names,
  branchId = '',
  branches = [],
  isAllBranches = false,
  getNamesForBranch,
  claimFilters = DEFAULT_CLAIM_FILTERS,
  initialSearch = null,
  onOpenHistory,
  onDataChange,
}) {
  const urnLabel = useUrnLabel();
  const urnLength = useUrnLength();
  const { claims, loading, addStatus, createClaim, resolveClaim, toggleHighCost, deleteClaim } = useClaims('pending', branchId);

  // New entry form
  const [newUrn, setNewUrn] = useState('');
  const [newPatientName, setNewPatientName] = useState('');
  const [newFilterKeys, setNewFilterKeys] = useState([]);
  const [newFilterOpen, setNewFilterOpen] = useState(false);
  const newFilterRef = useRef(null);
  const [newDate, setNewDate] = useState(todayDateString());

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (newFilterRef.current && !newFilterRef.current.contains(e.target)) {
        setNewFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  const [newStatus, setNewStatus] = useState('');
  const [newName, setNewName] = useState('');
  const [formBranchId, setFormBranchId] = useState('');
  const [creating, setCreating] = useState(false);

  // Duplicate warning
  const [dupWarning, setDupWarning] = useState(null);
  const [pendingCreate, setPendingCreate] = useState(null);

  // Resolve modal
  const [resolveModal, setResolveModal] = useState(null);

  // Search & filter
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

  const handleUrnChange = (val) => {
    const cleaned = val.replace(/[^0-9]/g, '').slice(0, urnLength);
    setNewUrn(cleaned);
  };

  const handleCreateClaim = async () => {
    if (newUrn.length !== urnLength) {
      alert(`${urnLabel} must be ${urnLength} digits`);
      return;
    }
    if (!newStatus.trim()) {
      alert('Initial Action is required');
      return;
    }
    if (!newName.trim()) {
      alert('Please enter your name');
      return;
    }

    const targetBranch = isAllBranches ? formBranchId : branchId;
    if (!targetBranch) {
      alert('Please select a branch');
      return;
    }

    const customTags = newFilterKeys.filter((k) => k !== 'high_cost' && k !== 'hdm');
    const payload = {
      urn: newUrn.trim(),
      patient_name: newPatientName.trim(),
      is_high_cost: newFilterKeys.includes('high_cost'),
      is_hdm: newFilterKeys.includes('hdm'),
      tags: customTags,
      entry_date: newDate,
      initial_status: newStatus.trim(),
      created_by: newName.trim(),
      branch_id: targetBranch,
    };

    // Check for duplicate URN
    const existing = claims.find((c) => c.urn === newUrn.trim());
    if (existing && !pendingCreate) {
      setDupWarning(existing);
      setPendingCreate(payload);
      return;
    }

    setCreating(true);
    try {
      await createClaim(payload);
      setNewUrn('');
      setNewPatientName('');
      setNewFilterKeys([]);
      setNewDate(todayDateString());
      setNewStatus('');
      setPendingCreate(null);
      onDataChange?.();
    } catch (err) {
      alert(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDupConfirm = async () => {
    setDupWarning(null);
    if (pendingCreate) {
      setCreating(true);
      try {
        await createClaim(pendingCreate);
        setNewUrn('');
        setNewPatientName('');
        setNewFilterKeys([]);
        setNewDate(todayDateString());
        setNewStatus('');
        setPendingCreate(null);
        onDataChange?.();
      } catch (err) {
        alert(err.message);
      } finally {
        setCreating(false);
      }
    }
  };

  const handleDupAppend = async () => {
    if (!dupWarning) return;
    const statusToAppend = newStatus.trim() || 'Additional request logged';
    const userToUse = newName.trim();
    try {
      await addStatus(dupWarning.id, statusToAppend, userToUse);
      setDupWarning(null);
      setPendingCreate(null);
      setNewUrn('');
      setNewPatientName('');
      setNewFilterKeys([]);
      setNewStatus('');
      onDataChange?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleResolve = async (userName, comment) => {
    if (!resolveModal) return;
    try {
      await resolveClaim(resolveModal.id, userName, comment);
      setResolveModal(null);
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
    const res = await fetch(`/api/claims?tab=pending&from=${from}&to=${to}&all_dates=true`, { credentials: 'include' });
    const data = await res.json();
    exportClaimsToExcel(data, from, to, 'Pending', urnLabel);
  };

  return (
    <div className="space-y-4">
      {/* New Entry Form - Reordered with Name at the end */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Log New Claim
          </h2>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          {/* 1. URN */}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {urnLabel}
            </label>
            <input
              type="text"
              maxLength={urnLength}
              value={newUrn}
              onChange={(e) => handleUrnChange(e.target.value)}
              placeholder={`${urnLength} digits`}
              className="w-28 border border-slate-300 dark:border-[#2D3E44] focus:ring-teal-500 bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1"
            />
          </div>

          {/* 2. Patient First Name */}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Patient Name
            </label>
            <input
              type="text"
              value={newPatientName}
              onChange={(e) => setNewPatientName(e.target.value)}
              placeholder="First name"
              className="w-32 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* 3. Claim Class / Filter Flags (Multi-select Dropdown) */}
          <div className="relative" ref={newFilterRef}>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Filters
            </label>
            <button
              type="button"
              onClick={() => setNewFilterOpen((prev) => !prev)}
              className={`min-w-36 px-3 py-2 text-xs rounded-lg border transition cursor-pointer flex items-center justify-between gap-2 ${
                newFilterKeys.length > 0
                  ? 'bg-teal-500/10 border-teal-500/40 text-teal-700 dark:text-[#00C7B7] font-semibold'
                  : 'bg-slate-50/50 dark:bg-[#0E1E25] border-slate-300 dark:border-[#2D3E44] text-slate-600 dark:text-slate-300 hover:border-teal-500/50'
              }`}
            >
              <span className="truncate max-w-36">
                {newFilterKeys.length === 0
                  ? 'Select filters...'
                  : newFilterKeys.length <= 2
                  ? claimFilters
                      .filter((f) => newFilterKeys.includes(f.key))
                      .map((f) => f.label)
                      .join(', ')
                  : `${newFilterKeys.length} selected`}
              </span>
              <span className="text-[10px] text-slate-400 shrink-0">{newFilterOpen ? '▴' : '▾'}</span>
            </button>

            {newFilterOpen && (
              <div className="absolute left-0 z-40 mt-1 w-56 bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-xl shadow-xl py-1.5">
                <div className="px-3 py-1.5 border-b border-slate-100 dark:border-[#2D3E44]/60 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Select Filters
                  </span>
                  {newFilterKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setNewFilterKeys([])}
                      className="text-[10px] font-medium text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto py-1">
                  {claimFilters.map((f) => {
                    const checked = newFilterKeys.includes(f.key);
                    const style = getFilterColorStyle(f.color);
                    return (
                      <label
                        key={f.key}
                        className="w-full px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#22353D]/60 transition flex items-center gap-2.5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewFilterKeys((prev) =>
                              prev.includes(f.key) ? prev.filter((k) => k !== f.key) : [...prev, f.key]
                            )
                          }
                          className="w-3.5 h-3.5 rounded accent-teal-600 dark:accent-[#00C7B7]"
                        />
                        <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                        <span className="truncate flex-1">{f.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 4. Date */}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Date
            </label>
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* 5. Initial Action */}
          <div className="flex-1 min-w-56">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Initial Action
            </label>
            <div className="flex gap-1.5">
              <QuickStatusPresets onSelect={setNewStatus} />
              <input
                type="text"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                placeholder="Action taken on claim..."
                className="flex-1 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* 6. Branch (only when Admin is on All Branches) */}
          {isAllBranches && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Branch
              </label>
              <select
                value={formBranchId}
                onChange={(e) => setFormBranchId(e.target.value)}
                className="border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                <option value="">Select branch...</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>{b.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* 7. User Name (Placed Last) */}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Your Name
            </label>
            <NameAutocomplete value={newName} onChange={setNewName} names={isAllBranches && formBranchId && getNamesForBranch ? getNamesForBranch(formBranchId) : names} required className="!py-2 !text-xs w-32" />
          </div>

          {/* Submit */}
          <div>
            <button
              onClick={handleCreateClaim}
              disabled={newUrn.length !== urnLength || !newStatus.trim() || !newName.trim() || creating}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-40 transition cursor-pointer"
            >
              {creating ? 'Saving...' : 'Register Claim'}
            </button>
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <SearchFilterBar
        onSearch={setSearchText}
        onFilter={setFilterCriteria}
        tabName="Pending"
        showHighCostFilter={true}
        claimFilters={claimFilters}
        names={names}
        externalSearch={initialSearch}
      >
        <ExportExcelButton onExport={handleExport} tabName="Pending" />
      </SearchFilterBar>

      {/* Claims Table */}
      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">Loading records...</div>
      ) : filteredClaims.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-[#2D3E44] rounded-2xl">
          No matching pending claims found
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
                  <th className="py-3 px-4 w-28 text-center">Action</th>
                  {role === 'admin' && <th className="py-3 px-3 w-12"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                {filteredClaims.map((claim) => (
                  <tr key={claim.id} className={`hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition ${getRowColorClass(claim.updated_at)}`}>
                    <td className="py-3 px-4 align-top">
                      <div className="space-y-0.5">
                        <button
                          onClick={() => onOpenHistory?.(claim.urn)}
                          className="font-mono text-xs font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer block"
                        >
                          {claim.urn}
                        </button>
                        {claim.patient_name && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            {claim.patient_name}
                          </div>
                        )}
                        {isAllBranches && claim.branch_name && (
                          <span className="inline-block text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#0E1E25] text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-[#2D3E44]">
                            {claim.branch_name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <StatusLogCell
                        claimId={claim.id}
                        statusEntries={claim.status_entries || []}
                        onAddStatus={handleAddStatus}
                        names={names}
                      />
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
                      <button
                        onClick={() => setResolveModal(claim)}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition cursor-pointer border border-emerald-500/30"
                      >
                        Resolve
                      </button>
                    </td>
                    {role === 'admin' && (
                      <td className="py-3 px-3 align-top text-center">
                        <button
                          onClick={async () => { if (confirm('Permanently delete claim?')) { await deleteClaim(claim.id); onDataChange?.(); } }}
                          className="p-1 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                          title="Delete entry"
                        >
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
              <div key={claim.id} className={`p-4 space-y-3 ${getRowColorClass(claim.updated_at)}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={() => onOpenHistory?.(claim.urn)}
                        className="font-mono text-sm font-bold text-teal-600 dark:text-[#00C7B7] hover:underline"
                      >
                        {urnLabel}: {claim.urn}
                      </button>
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
                    </div>
                    {claim.patient_name && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        Patient: {claim.patient_name}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {formatDate(claim.entry_date)}
                  </span>
                </div>
                <StatusLogCell
                  claimId={claim.id}
                  statusEntries={claim.status_entries || []}
                  onAddStatus={handleAddStatus}
                  names={names}
                />
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#2D3E44]/40">
                  <button
                    onClick={() => setResolveModal(claim)}
                    className="px-3 py-1 text-xs font-semibold rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                  >
                    Resolve
                  </button>
                  {role === 'admin' && (
                    <button
                      onClick={async () => { if (confirm('Delete?')) { await deleteClaim(claim.id); onDataChange?.(); } }}
                      className="ml-auto text-slate-400 hover:text-rose-500 p-1"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Duplicate URN Warning */}
      <DuplicateURNWarning
        isOpen={!!dupWarning}
        onClose={() => { setDupWarning(null); setPendingCreate(null); }}
        onConfirm={handleDupConfirm}
        onAppendExisting={handleDupAppend}
        existingClaim={dupWarning}
        newStatusText={newStatus.trim()}
        newUserName={newName.trim()}
      />

      {/* Resolve Confirmation Modal */}
      <ConfirmActionModal
        isOpen={!!resolveModal}
        onClose={() => setResolveModal(null)}
        onConfirm={handleResolve}
        title="Resolve Claim"
        message={`Mark ${urnLabel} ${resolveModal?.urn} as resolved?`}
        requireName
        requireComment={true}
        commentLabel="Resolution Comment / Outcome"
        names={names}
      />
    </div>
  );
}
