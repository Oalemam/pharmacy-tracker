import { useState, useEffect } from 'react';
import { formatDateTime } from '../utils/dateHelpers';
import { useUrnLabel } from '../hooks/useUrnLabel';

export default function URNHistoryModal({ isOpen, onClose, urn }) {
  const urnLabel = useUrnLabel();
  const [timeline, setTimeline] = useState([]);
  const [claimContext, setClaimContext] = useState({});
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !urn) return;
    setLoading(true);
    fetch(`/api/history?urn=${encodeURIComponent(urn)}&filter=${filter}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        setTimeline(data.timeline || []);
        setClaimContext(data.claim_context || {});
      })
      .catch(() => setTimeline([]))
      .finally(() => setLoading(false));
  }, [isOpen, urn, filter]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getTypeBadge = (entry) => {
    if (entry.type === 'delivery') {
      return <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400">Delivery</span>;
    }
    if (entry.type === 'stock') {
      return <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400">Pending Stock</span>;
    }
    if (entry.type === 'refill') {
      return <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-600 dark:text-violet-400">Early Refill</span>;
    }
    if (entry.type === 'transfer') {
      return <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">Branch Transfer</span>;
    }
    if (entry.type === 'transaction') {
      return <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-600 dark:text-[#00C7B7]">Transaction</span>;
    }
    if (entry.type === 'event') {
      return <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400">{entry.event_type}</span>;
    }
    return <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">Update</span>;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12 md:pt-16">
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#2D3E44]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm px-2 py-0.5 rounded bg-teal-500/10 text-teal-600 dark:text-[#00C7B7] font-bold">
              {urn}
            </span>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Audit History & Timeline</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
            ✕
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25]/50 px-6">
          {[
            { key: 'all', label: 'All Actions' },
            { key: 'claims', label: 'Claim Updates' },
            { key: 'transactions', label: 'Transactions' },
            { key: 'deliveries', label: 'Deliveries' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`py-3 px-4 text-xs font-semibold border-b-2 transition cursor-pointer ${
                filter === tab.key
                  ? 'border-[#00C7B7] text-teal-600 dark:text-[#00C7B7]'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Timeline */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="text-center py-10 text-slate-400 text-xs">Loading audit trail...</div>
          ) : timeline.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs">No records logged for this {urnLabel}</div>
          ) : (
            <div className="space-y-4">
              {timeline.map((entry, i) => (
                <div key={entry.id || i} className="relative pl-6 pb-4 border-l-2 border-slate-200 dark:border-[#2D3E44] last:border-0 last:pb-0">
                  <div className="absolute -left-[5px] top-0 w-2 h-2 rounded-full bg-teal-500 ring-4 ring-white dark:ring-[#18282E]" />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-200">{entry.user_name}</span>
                      {getTypeBadge(entry)}
                      <span className="text-[11px] font-mono text-slate-400">{formatDateTime(entry.created_at)}</span>
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0E1E25] p-3 rounded-lg border border-slate-200/80 dark:border-[#2D3E44]">
                      {entry.type === 'transaction' ? (
                        <span><strong className="text-slate-900 dark:text-white">{entry.first_name}:</strong> {entry.content}</span>
                      ) : (
                        entry.content
                      )}
                    </div>
                    {entry.claim_id && claimContext[entry.claim_id] && (
                      <div className="text-[10px] text-slate-400 font-mono">
                        Claim register date: {claimContext[entry.claim_id].entry_date} by {claimContext[entry.claim_id].created_by}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
