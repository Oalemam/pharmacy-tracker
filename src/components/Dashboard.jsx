export default function Dashboard({ stats, onTabChange, hiddenTabs = [], tabs = [] }) {
  const cardMeta = {
    'pending': { defaultLabel: 'Pending Claims', count: stats.pending_count, indicator: 'bg-amber-500' },
    'not-actioned': { defaultLabel: 'Action Required', count: stats.not_actioned_count, indicator: 'bg-rose-500' },
    'resolved': { defaultLabel: 'Resolved Today', count: stats.resolved_today_count, indicator: 'bg-emerald-500' },
    'transactions': { defaultLabel: 'Transactions Today', count: stats.transactions_today_count, indicator: 'bg-teal-500' },
    'pending-stocks': { defaultLabel: 'Pending Stocks', count: stats.pending_stocks_count, indicator: 'bg-sky-500' },
    'cancelled-deliveries': { defaultLabel: 'Cancelled Deliveries', count: stats.cancelled_deliveries_count, indicator: 'bg-orange-500' },
    'early-refills': { defaultLabel: 'Early Refills', count: stats.early_refills_count, indicator: 'bg-violet-500' },
    'branch-medications': { defaultLabel: 'Branch Transfers', count: stats.branch_medications_count, indicator: 'bg-indigo-500' },
  };

  const orderedKeys = tabs.length > 0 ? tabs.map((t) => t.key) : Object.keys(cardMeta);
  const labelMap = Object.fromEntries(tabs.map((t) => [t.key, t.label]));

  const cards = orderedKeys
    .filter((k) => cardMeta[k] && !hiddenTabs.includes(k))
    .map((k) => ({
      key: k,
      tab: k,
      label: labelMap[k] || cardMeta[k].defaultLabel,
      count: cardMeta[k].count,
      indicator: cardMeta[k].indicator,
    }));

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((card) => (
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
      ))}
    </div>
  );
}
