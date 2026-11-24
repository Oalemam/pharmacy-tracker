import { useState } from 'react';
import { todayDateString, thirtyDaysAgoString } from '../utils/dateHelpers';

export default function SearchFilterBar({ onSearch, onFilter, tabName, showHighCostFilter = false, children }) {
  const [searchText, setSearchText] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [fromDate, setFromDate] = useState(thirtyDaysAgoString());
  const [toDate, setToDate] = useState(todayDateString());
  const [highCostOnly, setHighCostOnly] = useState(false);

  const handleSearch = (value) => {
    setSearchText(value);
    onSearch?.(value);
  };

  const handleApplyFilter = () => {
    onFilter?.({ from: fromDate, to: toDate, highCostOnly });
  };

  const handleToggleHighCost = () => {
    const next = !highCostOnly;
    setHighCostOnly(next);
    onFilter?.({ from: fromDate, to: toDate, highCostOnly: next });
  };

  const handleResetFilter = () => {
    setFromDate(thirtyDaysAgoString());
    setToDate(todayDateString());
    setHighCostOnly(false);
    setSearchText('');
    onSearch?.('');
    onFilter?.({ from: thirtyDaysAgoString(), to: todayDateString(), highCostOnly: false });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* Search */}
        <div className="relative flex-1 min-w-48">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={searchText}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder={`Search ${tabName} by URN or Patient name...`}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>

        {/* High Cost quick toggle pill */}
        {showHighCostFilter && (
          <button
            type="button"
            onClick={handleToggleHighCost}
            className={`px-3 py-2 text-xs rounded-lg border transition cursor-pointer flex items-center gap-1.5 ${
              highCostOnly
                ? 'bg-rose-500/10 border-rose-500/40 text-rose-600 dark:text-rose-400 font-semibold'
                : 'bg-white dark:bg-[#18282E] border-slate-300 dark:border-[#2D3E44] text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#22353D]'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${highCostOnly ? 'bg-rose-500' : 'bg-slate-400'}`} />
            <span>High Cost Only</span>
          </button>
        )}

        {/* Filter toggle */}
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`px-3 py-2 text-xs font-medium border rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
            showFilters
              ? 'bg-teal-500/10 border-teal-500/30 text-teal-600 dark:text-[#00C7B7]'
              : 'bg-white dark:bg-[#18282E] border-slate-300 dark:border-[#2D3E44] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#22353D]'
          }`}
        >
          <span>Date Filter</span>
        </button>

        {children}
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="flex flex-wrap items-end gap-3 p-3 bg-slate-50 dark:bg-[#18282E] rounded-xl border border-slate-200 dark:border-[#2D3E44]">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <button
            onClick={handleApplyFilter}
            className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg transition cursor-pointer"
          >
            Apply
          </button>
          <button
            onClick={handleResetFilter}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 bg-white dark:bg-[#0E1E25] border border-slate-300 dark:border-[#2D3E44] rounded-lg hover:bg-slate-50 dark:hover:bg-[#18282E] transition cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}
    </div>
  );
}
