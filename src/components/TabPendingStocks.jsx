import { useState, useEffect, useCallback, useMemo } from 'react';
import NameAutocomplete from './NameAutocomplete';
import ConfirmActionModal from './ConfirmActionModal';
import SearchFilterBar from './SearchFilterBar';
import CollapsibleArchiveSection from './CollapsibleArchiveSection';
import { formatDate } from '../utils/dateHelpers';
import { getMentionQuery } from '../utils/searchHelpers';
import { useUrnLabel } from '../hooks/useUrnLabel';
import { getCached, setCached } from '../utils/dataCache';

const API = '/api';

export default function TabPendingStocks({ role, names = [], branchId = '', branches = [], isAllBranches = false, getNamesForBranch, onOpenHistory, onDataChange }) {
  const urnLabel = useUrnLabel();
  const cacheKey = `pending-stocks:${branchId || 'all'}`;
  const [items, setItems] = useState(() => getCached(cacheKey, 45000)?.data || []);
  const [loading, setLoading] = useState(() => !getCached(cacheKey, 45000));
  const [error, setError] = useState(null);
  const [searchText, setSearchText] = useState('');

  // Form state
  const [newUrn, setNewUrn] = useState('');
  const [newPatient, setNewPatient] = useState('');
  const [newMed, setNewMed] = useState('');
  const [newName, setNewName] = useState('');
  const [formBranchId, setFormBranchId] = useState('');
  const [creating, setCreating] = useState(false);

  // Modal state
  const [modal, setModal] = useState({ open: false, action: null, id: null });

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
      const res = await fetch(`${API}/pending-stocks${qs}`, { credentials: 'include' });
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
      return items.filter((r) => !mention || (r.created_by || '').toLowerCase().includes(mention));
    }
    const q = searchText.toLowerCase();
    return items.filter((r) =>
      r.urn.includes(q) ||
      (r.patient_name || '').toLowerCase().includes(q) ||
      r.medication.toLowerCase().includes(q)
    );
  }, [items, searchText]);

  const handleCreate = async () => {
    if (newUrn.length !== 7) { alert(`${urnLabel} must be 7 digits`); return; }
    if (!newMed.trim() || !newName.trim()) { alert('Medication and name required'); return; }
    const targetBranch = isAllBranches ? formBranchId : branchId;
    if (!targetBranch) { alert('Please select a branch'); return; }
    setCreating(true);
    try {
      const res = await fetch(`${API}/pending-stocks`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urn: newUrn, patient_name: newPatient, medication: newMed, created_by: newName, branch_id: targetBranch }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setNewUrn(''); setNewPatient(''); setNewMed(''); 
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
    finally { setCreating(false); }
  };

  const handleFlagAvailable = async (userName) => {
    if (!userName || !modal.id) return;
    try {
      const res = await fetch(`${API}/pending-stocks?id=${modal.id}&action=flag_available`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flagged_by: userName }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setModal({ open: false, action: null, id: null });
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
  };

  const handleFlagUnavailable = async (userName) => {
    if (!userName || !modal.id) return;
    try {
      const res = await fetch(`${API}/pending-stocks?id=${modal.id}&action=flag_unavailable`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unflagged_by: userName }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setModal({ open: false, action: null, id: null });
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
  };

  const handleAcknowledge = async (userName, comment) => {
    if (!userName) return;
    try {
      const res = await fetch(`${API}/pending-stocks?id=${modal.id}&action=acknowledge`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acknowledged_by: userName, acknowledge_comment: comment }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      setModal({ open: false, action: null, id: null });
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this entry?')) return;
    try {
      await fetch(`${API}/pending-stocks?id=${id}`, { method: 'DELETE', credentials: 'include' });
      await fetchItems(true); onDataChange?.();
    } catch (e) { alert(e.message); }
  };

  return (
    <div className="space-y-4">
      {/* Entry Form */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3.5">Log Pending Stock</h2>
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">{urnLabel}</label>
            <input type="text" maxLength={7} value={newUrn}
              onChange={(e) => setNewUrn(e.target.value.replace(/[^0-9]/g, '').slice(0, 7))}
              placeholder="0012345"
              className="w-28 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Patient Name</label>
            <input type="text" value={newPatient} onChange={(e) => setNewPatient(e.target.value)}
              placeholder="First name"
              className="w-36 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div className="flex-1 min-w-56">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Medication Pending</label>
            <input type="text" value={newMed} onChange={(e) => setNewMed(e.target.value)}
              placeholder="Medication name / details..."
              className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          {isAllBranches && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Branch</label>
              <select value={formBranchId} onChange={(e) => setFormBranchId(e.target.value)}
                className="border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500">
                <option value="">Select branch...</option>
                {branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Your Name</label>
            <NameAutocomplete value={newName} onChange={setNewName} names={isAllBranches && formBranchId && getNamesForBranch ? getNamesForBranch(formBranchId) : names} required className="!py-2 !text-xs w-36" />
          </div>
          <button onClick={handleCreate} disabled={newUrn.length !== 7 || !newMed.trim() || !newName.trim() || creating}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-40 transition cursor-pointer">
            {creating ? 'Saving...' : 'Add Entry'}
          </button>
        </div>
      </div>

      <SearchFilterBar onSearch={setSearchText} tabName="Pending Stocks" names={names} />

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">Loading...</div>
      ) : error ? (
        <div className="text-center py-12 text-rose-500 text-xs">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-[#2D3E44] rounded-2xl">No pending stocks</div>
      ) : (
        <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
          {/* Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 w-28 font-mono">{urnLabel}</th>
                  <th className="py-3 px-4 w-36">Patient</th>
                  <th className="py-3 px-4">Medication Pending</th>
                  <th className="py-3 px-4 w-28">Date Added</th>
                  <th className="py-3 px-4 w-28">Status</th>
                  <th className="py-3 px-4 w-36">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                {filtered.map((r) => (
                  <tr key={r.id}
                    className={`transition ${r.status === 'available' ? 'border-l-4 border-teal-500 bg-teal-50/30 dark:bg-teal-950/20' : 'hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40'}`}>
                    <td className="py-3 px-4 font-mono">
                      <button
                        onClick={() => onOpenHistory?.(r.urn)}
                        className="font-mono text-xs font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer"
                      >
                        {r.urn}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{r.patient_name || '—'}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{r.medication}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">{formatDate(r.created_at)}</td>
                    <td className="py-3 px-4">
                      {r.status === 'available'
                        ? <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 uppercase">Available</span>
                        : <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400 uppercase">Pending</span>}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {r.status === 'pending' && (
                          <button onClick={() => setModal({ open: true, action: 'flag_available', id: r.id })}
                            className="text-[10px] px-2 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 hover:bg-teal-500/20 font-semibold transition cursor-pointer">
                            Mark Available
                          </button>
                        )}
                        {r.status === 'available' && (
                          <>
                            <button onClick={() => setModal({ open: true, action: 'flag_unavailable', id: r.id })}
                              className="text-[10px] px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 font-semibold transition cursor-pointer">
                              Unavailable
                            </button>
                            <button onClick={() => setModal({ open: true, action: 'acknowledge', id: r.id })}
                              className="text-[10px] px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 font-semibold transition cursor-pointer">
                              Acknowledge
                            </button>
                          </>
                        )}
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

          {/* Mobile */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
            {filtered.map((r) => (
              <div key={r.id} className={`p-4 space-y-2 ${r.status === 'available' ? 'border-l-4 border-teal-500' : ''}`}>
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => onOpenHistory?.(r.urn)}
                    className="font-mono text-sm font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer"
                  >
                    {urnLabel}: {r.urn}
                  </button>
                  {r.status === 'available'
                    ? <span className="text-[10px] font-mono font-bold text-teal-600 uppercase">Available</span>
                    : <span className="text-[10px] font-mono text-slate-500 uppercase">Pending</span>}
                </div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">{r.patient_name || '—'}</div>
                <div className="text-xs text-slate-600 dark:text-slate-300">{r.medication}</div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-[#2D3E44]/40">
                  <span className="text-[11px] text-slate-400">{formatDate(r.created_at)}</span>
                  <div className="flex items-center gap-2">
                    {r.status === 'pending' && (
                      <button onClick={() => setModal({ open: true, action: 'flag_available', id: r.id })} className="text-[10px] px-2 py-1 rounded-lg bg-teal-500/10 text-teal-600 font-semibold cursor-pointer">Mark Available</button>
                    )}
                    {r.status === 'available' && (
                      <>
                        <button onClick={() => setModal({ open: true, action: 'flag_unavailable', id: r.id })} className="text-[10px] px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 font-semibold cursor-pointer">Unavailable</button>
                        <button onClick={() => setModal({ open: true, action: 'acknowledge', id: r.id })} className="text-[10px] px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 font-semibold cursor-pointer">Acknowledge</button>
                      </>
                    )}
                    {role === 'admin' && (
                      <button onClick={() => handleDelete(r.id)} className="text-[10px] text-rose-500 font-semibold cursor-pointer">Delete</button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <CollapsibleArchiveSection
        title="Acknowledged Stocks Archive"
        buttonLabel="Archive"
        endpoint={`/api/pending-stocks?archive=true${branchId ? `&branch_id=${encodeURIComponent(branchId)}` : ''}`}
        exportFilenamePrefix="PendingStocks_Archive"
        refreshTrigger={items.length}
        columns={[
          { header: urnLabel, key: 'urn', mono: true },
          { header: 'Patient', key: 'patient_name' },
          { header: 'Medication', key: 'medication' },
          { header: 'Added By', key: 'created_by' },
          { header: 'Acknowledged By', key: 'acknowledged_by' },
          { header: 'Comment', key: 'acknowledge_comment' },
          { header: 'Acknowledged At', key: 'acknowledged_at', mono: true, render: (r) => formatDate(r.acknowledged_at), accessor: (r) => formatDate(r.acknowledged_at) },
        ]}
      />

      <ConfirmActionModal
        isOpen={modal.open && modal.action === 'flag_available'}
        onClose={() => setModal({ open: false, action: null, id: null })}
        onConfirm={handleFlagAvailable}
        title="Mark Stock as Available"
        message="Sign off that this medication is now available in stock."
        requireName
        names={names}
      />

      <ConfirmActionModal
        isOpen={modal.open && modal.action === 'flag_unavailable'}
        onClose={() => setModal({ open: false, action: null, id: null })}
        onConfirm={handleFlagUnavailable}
        title="Mark Stock as Unavailable"
        message="Return this medication to the pending stock queue."
        requireName
        names={names}
      />

      <ConfirmActionModal
        isOpen={modal.open && modal.action === 'acknowledge'}
        onClose={() => setModal({ open: false, action: null, id: null })}
        onConfirm={handleAcknowledge}
        title="Acknowledge Stock Received"
        message="Confirm that the medication is now in stock and has been processed."
        requireName
        requireComment
        commentLabel="Comment (optional)"
        names={names}
      />
    </div>
  );
}
