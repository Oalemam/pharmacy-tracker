export default function Dashboard({ stats, onTabChange }) {
  const cards = [
    {
      key: 'pending',
      label: 'Pending Claims',
      count: stats.pending_count,
      indicator: 'bg-amber-500',
      tab: 'pending',
    },
    {
      key: 'not-actioned',
      label: 'Action Required',
      count: stats.not_actioned_count,
      indicator: 'bg-rose-500',
      tab: 'not-actioned',
    },
    {
      key: 'resolved',
      label: 'Resolved Today',
      count: stats.resolved_today_count,
      indicator: 'bg-emerald-500',
      tab: 'resolved',
    },
    {
      key: 'transactions',
      label: 'Transactions Today',
      count: stats.transactions_today_count,
      indicator: 'bg-teal-500',
      tab: 'transactions',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((card) => (
        <button
          key={card.key}
          onClick={() => onTabChange(card.tab)}
          className="group relative flex flex-col justify-between p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] hover:border-teal-500/50 dark:hover:border-teal-500/50 transition cursor-pointer text-left shadow-xs overflow-hidden"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {card.label}
            </span>
            <span className={`w-2 h-2 rounded-full ${card.indicator}`} />
          </div>
          <div className="text-2xl font-bold font-mono tracking-tight text-slate-900 dark:text-white">
            {card.count}
          </div>
          <div className="absolute inset-x-0 bottom-0 h-0.5 bg-transparent group-hover:bg-[#00C7B7] transition-colors" />
        </button>
      ))}
    </div>
  );
}
