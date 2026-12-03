import { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import NameAutocomplete from './NameAutocomplete';
import ConfirmActionModal from './ConfirmActionModal';
import SearchFilterBar from './SearchFilterBar';
import CollapsibleArchiveSection from './CollapsibleArchiveSection';
import { formatDate, todayDateString } from '../utils/dateHelpers';
import { getMentionQuery, matchesNormalizedSearch, normalizeSearchValue } from '../utils/searchHelpers';
import { useUrnLabel, useUrnLength } from '../hooks/useUrnLabel';
import { getCached, setCached } from '../utils/dataCache';
import { exportToExcel } from '../utils/exportExcel';

const CancelledBatchImportModal = lazy(() => import('./CancelledBatchImportModal'));

const API = '/api';

function formatAmountDisplay(val) {
  if (val === 0 || val === '0') return '0';
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  return Number.isFinite(num) ? String(num) : '—';
}

function getClaimComment(row) {
  if (row?.claim_comment) return row.claim_comment;
  const marker = '[Claim Comment] ';
  const idx = (row?.notes || '').indexOf(marker);
  return idx >= 0 ? row.notes.slice(idx + marker.length).trim() : '';
}

export default function TabCancelledDeliveries({ role, names = [], branchId = '', branches = [], isAllBranches = false, getNamesForBranch, initialSearch = null, onOpenHistory, onDataChange }) {
  const urnLabel = useUrnLabel();
  const urnLength = useUrnLength();
  const cacheKey = `cancelled-deliveries:${branchId || 'all'}`;
  const [items, setItems] = useState(() => getCached(cacheKey, 45000)?.data || []);
  const [loading, setLoading] = useState(() => !getCached(cacheKey, 45000));
  const [error, setError] = useState(null);
  const [searchText, setSearchText] = useState('');

  const [newUrn, setNewUrn] = useState('');
  const [newPatient, setNewPatient] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newReason, setNewReason] = useState('');
  const [newOrderNumber, setNewOrderNumber] = useState('');
  const [newName, setNewName] = useState('');
  const [formBranchId, setFormBranchId] = useState('');
  const [creating, setCreating] = useState(false);

  const [modal, setModal] = useState({ open: false, id: null });
  const [batchModalOpen, setBatchModalOpen] = useState(false);

  const fetchItems = useCallback(async (force = false) => {
    const cached = !force ? getCached(cacheKey, 45000) : null;
    if (cached) {
      setItems(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    } else {
      setLoading(true);
    }
    try {
      const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : '';
      const res = await fetch(`${API}/cancelled-deliveries${qs}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load');
      const data = await res.json();
      setItems(data);
      setCached(cacheKey, data);
    } catch (e) { if (!cached) setError(e.message); }
    finally { setLoading(false); }
  }, [branchId, cacheKey]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const filtered = useMemo(() => {
    if (!searchText) return items;
    const mention = getMentionQuery(searchText);
    if (mention !== null) {
      return items.filter((r) => !mention || normalizeSearchValue(r.created_by).includes(mention));
    }
    return items.filter((r) =>
      matchesNormalizedSearch(searchText, [r.urn, r.patient_name, r.order_number, r.cancellation_reason, r.notes, r.created_by])
    );
  }, [items, searchText]);

  const existingActiveOrders = useMemo(
    () => items.map((r) => r.order_number).filter(Boolean),
    [items]
  );

  const isAmountEntered = newAmount !== '' && Number.isFinite(Number(newAmount)) && Number(newAmount) >= 0;

  const handleCreate = async () => {
    const cleanedUrn = newUrn.trim();
    if (!cleanedUrn) { alert(`${urnLabel} is required`); return; }
    if (!newDate) { alert('Date is required'); return; }
    if (!isAmountEntered) { alert('Total Amount is required (0 or greater)'); return; }
    const targetBranch = isAllBranches ? formBranchId : branchId;
    if (!targetBranch) { alert('Please select a branch'); return; }
    setCreating(true);
    try {
      const res = await fetch(`${API}/cancelled-deliveries`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urn: cleanedUrn,
          patient_name: newPatient.trim(),
          delivery_date: newDate,
          total_amount: Number(newAmount),
          cancellation_reason: newReason.trim(),
          order_number: newOrderNumber.trim(),
          created_by: newName,
          branch_id: targetBranch,
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Failed to add entry'); }
      setNewUrn(''); setNewPatient(''); setNewDate(''); setNewAmount(''); setNewReason(''); setNewOrderNumber('');
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
    finally { setCreating(false); }
  };

  const handleClaim = async (userName, comment) => {
    if (!userName) return;
    try {
      const res = await fetch(`${API}/cancelled-deliveries?id=${modal.id}&action=claim`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimed_by: userName, claim_comment: comment || '' }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setModal({ open: false, id: null });
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this entry?')) return;
    try {
      await fetch(`${API}/cancelled-deliveries?id=${id}`, { method: 'DELETE', credentials: 'include' });
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
  };

  const handleExportActive = () => {
    const columns = [
      { header: urnLabel, accessor: (r) => r.urn || '' },
      { header: 'Customer Name', accessor: (r) => r.patient_name || '' },
      { header: 'Date', accessor: (r) => formatDate(r.delivery_date) },
      { header: 'Total Amount', accessor: (r) => (r.total_amount === 0 || r.total_amount ? Number(r.total_amount) : '') },
      { header: 'Cancellation Reason', accessor: (r) => r.cancellation_reason || r.notes || '' },
      { header: 'Order ID', accessor: (r) => r.order_number || '' },
      { header: 'Date Logged', accessor: (r) => formatDate(r.created_at) },
      { header: 'Logged By', accessor: (r) => r.created_by || '' },
      ...(isAllBranches ? [{ header: 'Branch', accessor: (r) => r.branch_name || '' }] : []),
    ];
    exportToExcel(filtered, columns, `CancelledDeliveries_${todayDateString()}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Log Cancelled Delivery
          </h2>
          <button
            type="button"
            onClick={() => setBatchModalOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg transition cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>Add Entries (Batch / QR)</span>
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">{urnLabel}</label>
            <input
              type="text"
              value={newUrn}
              onChange={(e) => setNewUrn(e.target.value)}
              placeholder={`${urnLabel} (any)`}
              className="w-28 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Customer Name</label>
            <input
              type="text"
              value={newPatient}
              onChange={(e) => setNewPatient(e.target.value)}
              placeholder="Customer name"
              className="w-36 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Date</label>
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-36 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Total Amount</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="0"
              className="w-24 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div className="flex-1 min-w-44">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Cancellation Reason</label>
            <input
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="Reason / notes..."
              className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Order ID</label>
            <input
              type="text"
              value={newOrderNumber}
              onChange={(e) => setNewOrderNumber(e.target.value)}
              placeholder="Order #"
              className="w-28 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          {isAllBranches && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Branch</label>
              <select
                value={formBranchId}
                onChange={(e) => setFormBranchId(e.target.value)}
                className="border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                <option value="">Select branch...</option>
                {branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Your Name</label>
            <NameAutocomplete
              value={newName}
              onChange={setNewName}
              names={isAllBranches && formBranchId && getNamesForBranch ? getNamesForBranch(formBranchId) : names}
              className="!py-2 !text-xs w-36"
            />
          </div>
          <button
            onClick={handleCreate}
            disabled={!newUrn.trim() || !newDate || !isAmountEntered || creating}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-40 transition cursor-pointer"
          >
            {creating ? 'Saving...' : 'Add Entry'}
          </button>
        </div>
        {newUrn.trim() && newUrn.trim().length !== urnLength && (
          <div className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
            Note: {urnLabel} differs from standard {urnLength} digits (allowed).
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex-1 min-w-60">
          <SearchFilterBar onSearch={setSearchText} tabName="Cancelled Deliveries" names={names} externalSearch={initialSearch} />
        </div>
        {filtered.length > 0 && (
          <button
            type="button"
            onClick={handleExportActive}
            className="px-3 py-2 text-xs font-medium border border-slate-300 dark:border-[#2D3E44] rounded-xl bg-white dark:bg-[#18282E] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#22353D] transition cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Export Excel</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">Loading...</div>
      ) : error ? (
        <div className="text-center py-12 text-rose-500 text-xs">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-[#2D3E44] rounded-2xl">No cancelled deliveries</div>
      ) : (
        <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 w-28 font-mono">{urnLabel}</th>
                  <th className="py-3 px-4 w-36">Customer Name</th>
                  <th className="py-3 px-4 w-28">Date</th>
                  <th className="py-3 px-4 w-24">Total Amt</th>
                  <th className="py-3 px-4">Cancellation Reason</th>
                  <th className="py-3 px-4 w-28 font-mono">Order ID</th>
                  <th className="py-3 px-4 w-28">Date Logged</th>
                  <th className="py-3 px-4 w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                    <td className="py-3 px-4 font-mono">
                      <button
                        type="button"
                        onClick={() => onOpenHistory?.(r.urn)}
                        className="font-mono font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer"
                      >
                        {r.urn}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{r.patient_name || '—'}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">{formatDate(r.delivery_date)}</td>
                    <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-200">{formatAmountDisplay(r.total_amount)}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{r.cancellation_reason || r.notes || '—'}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-700 dark:text-slate-200">{r.order_number || '—'}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">{formatDate(r.created_at)}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setModal({ open: true, id: r.id })}
                          className="text-[10px] px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 font-semibold transition cursor-pointer"
                        >
                          Mark Claimed
                        </button>
                        {role === 'admin' && (
                          <button onClick={() => handleDelete(r.id)} className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
            {filtered.map((r) => (
              <div key={r.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onOpenHistory?.(r.urn)}
                    className="font-mono text-sm font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer"
                  >
                    {urnLabel}: {r.urn}
                  </button>
                  <span className="font-mono text-xs text-slate-500">{formatDate(r.delivery_date)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{r.patient_name || '—'}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">Amt: {formatAmountDisplay(r.total_amount)}</span>
                </div>
                {(r.cancellation_reason || r.notes) && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">{r.cancellation_reason || r.notes}</div>
                )}
                {r.order_number && (
                  <div className="text-[11px] font-mono text-slate-500">Order ID: {r.order_number}</div>
                )}
                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-[#2D3E44]/40">
                  <span className="text-[11px] text-slate-400">Logged {formatDate(r.created_at)}</span>
                  <div className="flex gap-2">
                    <button onClick={() => setModal({ open: true, id: r.id })} className="text-[10px] px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 font-semibold cursor-pointer">Mark Claimed</button>
                    {role === 'admin' && <button onClick={() => handleDelete(r.id)} className="text-[10px] text-rose-500 font-semibold cursor-pointer">Delete</button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <CollapsibleArchiveSection
        title="Claimed Home Deliveries"
        buttonLabel="Claimed Deliveries"
        endpoint={`/api/cancelled-deliveries?archive=true${branchId ? `&branch_id=${encodeURIComponent(branchId)}` : ''}`}
        exportFilenamePrefix="ClaimedDeliveries_Archive"
        refreshTrigger={items.length}
        searchText={searchText}
        forceOpenKey={initialSearch?.isArchive ? initialSearch.key : null}
        columns={[
          {
            header: urnLabel,
            key: 'urn',
            mono: true,
            render: (r) => r.urn ? (
              <button
                type="button"
                onClick={() => onOpenHistory?.(r.urn)}
                className="font-mono font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer"
              >
                {r.urn}
              </button>
            ) : '—',
          },
          { header: 'Customer Name', key: 'patient_name' },
          { header: 'Date', key: 'delivery_date', mono: true, render: (r) => formatDate(r.delivery_date), accessor: (r) => formatDate(r.delivery_date) },
          { header: 'Total Amt', key: 'total_amount', mono: true, render: (r) => formatAmountDisplay(r.total_amount), accessor: (r) => (r.total_amount === 0 || r.total_amount ? Number(r.total_amount) : '') },
          { header: 'Cancellation Reason', key: 'cancellation_reason', render: (r) => r.cancellation_reason || r.notes || '—', accessor: (r) => r.cancellation_reason || r.notes || '' },
          { header: 'Order ID', key: 'order_number', mono: true },
          { header: 'Comment', key: 'claim_comment', render: (r) => getClaimComment(r) || '—', accessor: (r) => getClaimComment(r) },
          { header: 'Claimed By', key: 'claimed_by' },
          { header: 'Claimed At', key: 'claimed_at', mono: true, render: (r) => formatDate(r.claimed_at), accessor: (r) => formatDate(r.claimed_at) },
        ]}
      />

      <ConfirmActionModal
        isOpen={modal.open}
        onClose={() => setModal({ open: false, id: null })}
        onConfirm={handleClaim}
        title="Mark as Claimed"
        message="Patient has collected their home delivery in-store."
        requireName
        requireComment
        commentLabel="Comment / Sign-off Note (optional)"
        names={names}
      />

      {batchModalOpen && (
        <Suspense fallback={null}>
          <CancelledBatchImportModal
            isOpen={batchModalOpen}
            onClose={() => setBatchModalOpen(false)}
            onSuccess={() => {
              fetchItems(true);
              onDataChange?.();
            }}
            branchId={branchId}
            branches={branches}
            isAllBranches={isAllBranches}
            names={names}
            getNamesForBranch={getNamesForBranch}
            existingActiveOrders={existingActiveOrders}
          />
        </Suspense>
      )}
    </div>
  );
}
