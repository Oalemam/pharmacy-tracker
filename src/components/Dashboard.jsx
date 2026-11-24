import { useState, useEffect } from 'react';

export default function Dashboard({ stats, onTabChange }) {
  const [expanded, setExpanded] = useState(() => {
    try { return localStorage.getItem('dashboard_expanded') === 'true'; } catch { return false; }
  });

  useEffect(() => {
    try { localStorage.setItem('dashboard_expanded', String(expanded)); } catch {}
  }, [expanded]);

  const primaryCards = [
    { key: 'pending', label: 'Pending Claims', count: stats.pending_count, indicator: 'bg-amber-500', tab: 'pending' },
    { key: 'not-actioned', label: 'Action Required', count: stats.not_actioned_count, indicator: 'bg-rose-500', tab: 'not-actioned' },
    { key: 'resolved', label: 'Resolved Today', count: stats.resolved_today_count, indicator: 'bg-emerald-500', tab: 'resolved' },
  ];

  const secondaryCards = [
    { key: 'transactions', label: 'Transactions Today', count: stats.transactions_today_count, indicator: 'bg-teal-500', tab: 'transactions' },
    { key: 'pending-stocks', label: 'Pending Stocks', count: stats.pending_stocks_count, indicator: 'bg-sky-500', tab: 'pending-stocks' },
    { key: 'cancelled-deliveries', label: 'Cancelled Deliveries', count: stats.cancelled_deliveries_count, indicator: 'bg-orange-500', tab: 'cancelled-deliveries' },
    { key: 'early-refills', label: 'Early Refills', count: stats.early_refills_count, indicator: 'bg-violet-500', tab: 'early-refills' },
    { key: 'branch-medications', label: 'Branch Transfers', count: stats.branch_medications_count, indicator: 'bg-indigo-500', tab: 'branch-medications' },
  ];

  const CardButton = ({ card }) => (
    <button
      key={card.key}
      onClick={() => onTabChange(card.tab)}
      className="group relative flex flex-col justify-between p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] hover:border-teal-500/50 dark:hover:border-teal-500/50 transition cursor-pointer text-left shadow-xs overflow-hidden"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
        <span className={`w-2 h-2 rounded-full ${card.indicator}`} />
      </div>
      <div className="text-2xl font-bold font-mono tracking-tight text-slate-900 dark:text-white">
        {card.count ?? 0}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-transparent group-hover:bg-[#00C7B7] transition-colors" />
    </button>
  );

  return (
    <div className="space-y-3">
      {/* Row 1 — always visible */}
      <div className="grid grid-cols-3 gap-3 relative">
        {primaryCards.map((c) => <CardButton key={c.key} card={c} />)}
        {/* More / Less toggle — positioned at far right of this row */}
        <button
          onClick={() => setExpanded((p) => !p)}
          className="absolute -right-0 top-1/2 -translate-y-1/2 translate-x-full ml-2 hidden lg:flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-[#00C7B7] transition px-2 py-1 cursor-pointer"
          title={expanded ? 'Collapse extra panels' : 'Show extra panels'}
        >
          {expanded ? 'Less ▴' : 'More ▾'}
        </button>
      </div>

      {/* Mobile More toggle */}
      <div className="lg:hidden flex justify-end">
        <button
          onClick={() => setExpanded((p) => !p)}
          className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-[#00C7B7] transition px-2 py-1 cursor-pointer"
        >
          {expanded ? 'Less ▴' : 'More panels ▾'}
        </button>
      </div>

      {/* Row 2 — collapsible */}
      {expanded && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {secondaryCards.map((c) => <CardButton key={c.key} card={c} />)}
        </div>
      )}
    </div>
  );
}
