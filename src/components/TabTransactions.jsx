import { useState, useMemo } from 'react';
import { useTransactions } from '../hooks/useTransactions';
import SearchFilterBar from './SearchFilterBar';
import ExportExcelButton from './ExportExcelButton';
import NameAutocomplete from './NameAutocomplete';
import TransactionUpdateCell from './TransactionUpdateCell';
import ConfirmActionModal from './ConfirmActionModal';
import CollapsibleArchiveSection from './CollapsibleArchiveSection';
import { formatDate } from '../utils/dateHelpers';
import { exportTransactionsToExcel } from '../utils/exportExcel';
import { getMentionQuery } from '../utils/searchHelpers';
import { useUrnLabel, useUrnLength } from '../hooks/useUrnLabel';

export default function TabTransactions({ role, names, branchId = '', branches = [], isAllBranches = false, getNamesForBranch, onOpenHistory, onDataChange }) {
  const urnLabel = useUrnLabel();
  const urnLength = useUrnLength();
  const { transactions, loading, createTransaction, deleteTransaction, addTransactionUpdate, closeTransaction, reopenTransaction } = useTransactions(branchId);

  const [newUrn, setNewUrn] = useState('');
  const [newFirstName, setNewFirstName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newName, setNewName] = useState('');
  const [formBranchId, setFormBranchId] = useState('');
  const [creating, setCreating] = useState(false);
  const [urnError, setUrnError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [closeModal, setCloseModal] = useState(null);
  const [archiveTrigger, setArchiveTrigger] = useState(0);

  const filteredTransactions = useMemo(() => {
    if (!searchText) return transactions;
    const mention = getMentionQuery(searchText);
    if (mention !== null) {
      return transactions.filter(
        (t) =>
          !mention ||
          (t.created_by || '').toLowerCase().includes(mention) ||
          (t.updates || []).some((u) => (u.user_name || '').toLowerCase().includes(mention))
      );
    }
    const q = searchText.toLowerCase();
    return transactions.filter(
      (t) =>
        (t.urn || '').toLowerCase().includes(q) ||
        (t.first_name || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.created_by || '').toLowerCase().includes(q)
    );
  }, [transactions, searchText]);

  const handleUrnChange = (val) => {
    const cleaned = val.replace(/[^0-9]/g, '').slice(0, urnLength);
    setNewUrn(cleaned);
  };

  const handleCreate = async () => {
    if (newUrn.trim() && newUrn.trim().length !== urnLength) {
      alert(`${urnLabel} must be ${urnLength} digits`);
      return;
    }
    if (!newName.trim()) return;

    const targetBranch = isAllBranches ? formBranchId : branchId;
    if (!targetBranch) {
      alert('Please select a branch');
      return;
    }

    setCreating(true);
    try {
      await createTransaction({
        urn: newUrn.trim(),
        first_name: newFirstName.trim(),
        description: newDesc.trim(),
        created_by: newName.trim(),
        branch_id: targetBranch,
      });
      setNewUrn('');
      setNewFirstName('');
      setNewDesc('');
      setUrnError('');
      onDataChange?.();
    } catch (err) {
      alert(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleExport = async (from, to) => {
    const res = await fetch(`/api/transactions?from=${from}&to=${to}&all_dates=true`, { credentials: 'include' });
    const data = await res.json();
    exportTransactionsToExcel(data, from, to, urnLabel);
  };

  const handleCloseTransaction = async (userName, comment) => {
    if (!closeModal) return;
    try {
      await closeTransaction(closeModal.id, userName, comment);
      setCloseModal(null);
      setArchiveTrigger((p) => p + 1);
      onDataChange?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleReopen = async (txId, userName) => {
    try {
      await reopenTransaction(txId, userName || 'Staff');
      setArchiveTrigger((p) => p + 1);
      onDataChange?.();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* New Entry Form */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Log Transaction
          </h2>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {urnLabel} (optional)
            </label>
            <input
              type="text"
              maxLength={urnLength}
              value={newUrn}
              onChange={(e) => handleUrnChange(e.target.value)}
              placeholder={`${urnLength} digits`}
              className="w-32 border border-slate-300 dark:border-[#2D3E44] focus:ring-teal-500 bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Patient First Name (optional)
            </label>
            <input
              type="text"
              value={newFirstName}
              onChange={(e) => setNewFirstName(e.target.value)}
              placeholder="First name"
              className="w-40 border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div className="flex-1 min-w-56">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Description
            </label>
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Transaction note / action..."
              className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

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

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Your Name
            </label>
            <NameAutocomplete value={newName} onChange={setNewName} names={isAllBranches && formBranchId && getNamesForBranch ? getNamesForBranch(formBranchId) : names} required className="!py-2 !text-xs w-36" />
          </div>

          <div>
            <button
              onClick={handleCreate}
              disabled={(newUrn.length > 0 && newUrn.length !== urnLength) || !newName.trim() || creating}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-40 transition cursor-pointer"
            >
              {creating ? 'Saving...' : 'Add Transaction'}
            </button>
          </div>
        </div>
      </div>

      <SearchFilterBar onSearch={setSearchText} tabName="Transactions" names={names}>
        <ExportExcelButton onExport={handleExport} tabName="Transactions" />
      </SearchFilterBar>

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">Loading records...</div>
      ) : filteredTransactions.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-[#2D3E44] rounded-2xl">
          No transactions registered
        </div>
      ) : (
        <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 w-32 font-mono">{urnLabel}</th>
                  <th className="py-3 px-4 w-40">First Name</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 w-32">Added By</th>
                  <th className="py-3 px-4 w-28">Date</th>
                  <th className="py-3 px-4 w-28 text-center">Action</th>
                  {role === 'admin' && <th className="py-3 px-3 w-12"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                    <td className="py-3 px-4 font-mono">
                      {tx.urn ? (
                        <button onClick={() => onOpenHistory?.(tx.urn)} className="font-mono text-xs font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer">
                          {tx.urn}
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{tx.first_name || '—'}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      <div>{tx.description}</div>
                      <TransactionUpdateCell
                        txId={tx.id}
                        updates={tx.updates || []}
                        onAddUpdate={addTransactionUpdate}
                        names={names}
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{tx.created_by}</td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-500 dark:text-slate-400">
                      {formatDate(tx.entry_date)}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <button
                        onClick={() => setCloseModal(tx)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 transition cursor-pointer inline-flex items-center gap-1"
                        title="Close and archive transaction with sign-off"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                        </svg>
                        <span>Close</span>
                      </button>
                    </td>
                    {role === 'admin' && (
                      <td className="py-3 px-3 text-center">
                        <button onClick={async () => { if (confirm('Delete transaction?')) { await deleteTransaction(tx.id); onDataChange?.(); } }} className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer">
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
            {filteredTransactions.map((tx) => (
              <div key={tx.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  {tx.urn ? (
                    <button onClick={() => onOpenHistory?.(tx.urn)} className="font-mono text-sm font-bold text-teal-600 dark:text-[#00C7B7] hover:underline">
                      {urnLabel}: {tx.urn}
                    </button>
                  ) : (
                    <span className="font-mono text-sm text-slate-400">No {urnLabel}</span>
                  )}
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{formatDate(tx.entry_date)}</span>
                </div>
                <div className="text-xs">
                  <span className="text-slate-400">Patient:</span> <span className="font-semibold text-slate-800 dark:text-slate-200">{tx.first_name || '—'}</span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">{tx.description}</div>
                <TransactionUpdateCell
                  txId={tx.id}
                  updates={tx.updates || []}
                  onAddUpdate={addTransactionUpdate}
                  names={names}
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-[#2D3E44]/40">
                  <span>Logged by {tx.created_by}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCloseModal(tx)}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                    >
                      Close & Sign-off
                    </button>
                    {role === 'admin' && (
                      <button onClick={async () => { if (confirm('Delete?')) { await deleteTransaction(tx.id); onDataChange?.(); } }} className="text-rose-500 hover:underline">
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Archive for Closed Transactions */}
      <CollapsibleArchiveSection
        title="Closed Transactions Archive"
        buttonLabel="Archived Transactions"
        endpoint={`/api/transactions?archive=true${branchId ? `&branch_id=${encodeURIComponent(branchId)}` : ''}`}
        exportFilenamePrefix="Closed_Transactions"
        refreshTrigger={archiveTrigger}
        searchText={searchText}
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
            accessor: (r) => r.urn || '—',
          },
          { header: 'Patient Name', key: 'first_name', accessor: (r) => r.first_name || '—' },
          { header: 'Description', key: 'description' },
          { header: 'Branch', key: 'branch_name', accessor: (r) => r.branch_name || '—' },
          { header: 'Logged By', key: 'created_by' },
          { header: 'Date', key: 'entry_date', accessor: (r) => formatDate(r.entry_date) },
          { header: 'Closed By', key: 'closed_by', accessor: (r) => r.closed_by || '—' },
          { header: 'Closed Date', key: 'closed_at', accessor: (r) => formatDate(r.closed_at) },
          { header: 'Sign-off Note', key: 'closed_note', accessor: (r) => r.closed_note || '—' },
        ]}
      />

      {/* Close & Archive Modal */}
      <ConfirmActionModal
        isOpen={!!closeModal}
        onClose={() => setCloseModal(null)}
        onConfirm={handleCloseTransaction}
        title="Complete & Archive Transaction"
        message={`Sign off and close transaction for ${closeModal?.urn ? `${urnLabel} ${closeModal.urn}` : (closeModal?.first_name ? `patient ${closeModal.first_name}` : 'this entry')}? Once closed, no further updates can be entered.`}
        requireName
        requireComment={false}
        commentLabel="Sign-off Remarks / Notes (Optional)"
        names={names}
      />
    </div>
  );
}
