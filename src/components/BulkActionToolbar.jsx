import { useState } from 'react';
import NameAutocomplete from './NameAutocomplete';
import QuickStatusPresets from './QuickStatusPresets';

export default function BulkActionToolbar({ selectedCount, selectedIds, onBulkUpdate, onBulkResolve, names = [] }) {
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkName, setBulkName] = useState('');
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolveName, setResolveName] = useState('');
  const [processing, setProcessing] = useState(false);

  if (selectedCount === 0) return null;

  const handleBulkUpdate = async () => {
    if (!bulkStatus.trim() || !bulkName.trim()) return;
    setProcessing(true);
    try {
      await onBulkUpdate(selectedIds, bulkStatus.trim(), bulkName.trim());
      setBulkStatus('');
      setBulkName('');
      setShowUpdateModal(false);
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkResolve = async () => {
    if (!resolveName.trim()) return;
    setProcessing(true);
    try {
      await onBulkResolve(selectedIds, resolveName.trim());
      setResolveName('');
      setShowResolveModal(false);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
      <div className="sticky bottom-4 mx-auto max-w-xl bg-white dark:bg-[#18282E] border border-slate-300 dark:border-[#2D3E44] rounded-2xl shadow-2xl p-3 flex items-center justify-between gap-3 z-20">
        <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-300 pl-2">
          {selectedCount} item{selectedCount > 1 ? 's' : ''} selected
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowUpdateModal(true)}
            className="px-3 py-1.5 text-xs font-semibold bg-teal-500/10 dark:bg-teal-500/20 text-teal-600 dark:text-[#00C7B7] border border-teal-500/30 rounded-lg hover:bg-teal-500/20 transition cursor-pointer"
          >
            Update Status
          </button>
          <button
            onClick={() => setShowResolveModal(true)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#00C7B7] hover:bg-[#00b0a2] text-slate-950 rounded-lg transition cursor-pointer"
          >
            Resolve Selected
          </button>
        </div>
      </div>

      {/* Bulk Update Modal */}
      {showUpdateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowUpdateModal(false)} />
          <div className="relative bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Batch Status Update</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Apply a synchronized action note to {selectedCount} selected claims.</p>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Your Name</label>
              <NameAutocomplete value={bulkName} onChange={setBulkName} names={names} required className="w-full !text-xs !py-2" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Status Note</label>
              <div className="flex gap-2">
                <QuickStatusPresets onSelect={setBulkStatus} />
                <input
                  type="text"
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value)}
                  placeholder="Action update..."
                  className="flex-1 border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowUpdateModal(false)} className="px-3.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-[#0E1E25] rounded-lg hover:bg-slate-200 dark:hover:bg-[#22353D] cursor-pointer">Cancel</button>
              <button
                onClick={handleBulkUpdate}
                disabled={!bulkStatus.trim() || !bulkName.trim() || processing}
                className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {processing ? 'Applying...' : 'Apply Update'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Resolve Modal */}
      {showResolveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowResolveModal(false)} />
          <div className="relative bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Batch Resolve</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Mark all {selectedCount} selected claims as resolved.</p>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Your Name</label>
              <NameAutocomplete value={resolveName} onChange={setResolveName} names={names} required className="w-full !text-xs !py-2" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowResolveModal(false)} className="px-3.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-[#0E1E25] rounded-lg hover:bg-slate-200 dark:hover:bg-[#22353D] cursor-pointer">Cancel</button>
              <button
                onClick={handleBulkResolve}
                disabled={!resolveName.trim() || processing}
                className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-500 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {processing ? 'Resolving...' : 'Confirm Resolution'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
