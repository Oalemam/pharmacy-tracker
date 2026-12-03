import { useState, useRef, useEffect } from 'react';
import { todayDateString, thirtyDaysAgoString } from '../utils/dateHelpers';
import { useUrnLabel } from '../hooks/useUrnLabel';
import { normalizeSearchValue } from '../utils/searchHelpers';

export default function SearchFilterBar({ onSearch, onFilter, tabName, showHighCostFilter = false, names = [], externalSearch = null, children }) {
  const urnLabel = useUrnLabel();
  const [searchText, setSearchText] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [fromDate, setFromDate] = useState(thirtyDaysAgoString());
  const [toDate, setToDate] = useState(todayDateString());
  const [highCostOnly, setHighCostOnly] = useState(false);
  const [hdmOnly, setHdmOnly] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const searchWrapRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setMentionOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (externalSearch?.key && externalSearch.query !== undefined) {
      setSearchText(externalSearch.query);
      setMentionOpen(false);
      onSearch?.(externalSearch.query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSearch?.key]);

  const trimmedStart = searchText.trimStart();
  const mentionQuery = trimmedStart.startsWith('@') ? normalizeSearchValue(trimmedStart.slice(1)) : null;
  const filteredNames = mentionQuery !== null
    ? names.filter((n) => normalizeSearchValue(n).includes(mentionQuery))
    : [];

  const handleSearch = (value) => {
    setSearchText(value);
    setMentionOpen(value.trimStart().startsWith('@') && names.length > 0);
    onSearch?.(value);
  };

  const handleSelectMention = (name) => {
    const val = `@${name}`;
    setSearchText(val);
    setMentionOpen(false);
    onSearch?.(val);
  };

  const handleApplyFilter = () => {
    onFilter?.({ from: fromDate, to: toDate, highCostOnly, hdmOnly });
  };

  const handleToggleHighCost = () => {
    const next = !highCostOnly;
    setHighCostOnly(next);
    onFilter?.({ from: fromDate, to: toDate, highCostOnly: next, hdmOnly });
  };

  const handleToggleHdm = () => {
    const next = !hdmOnly;
    setHdmOnly(next);
    onFilter?.({ from: fromDate, to: toDate, highCostOnly, hdmOnly: next });
  };

  const handleResetFilter = () => {
    setFromDate(thirtyDaysAgoString());
    setToDate(todayDateString());
    setHighCostOnly(false);
    setHdmOnly(false);
    setSearchText('');
    setMentionOpen(false);
    onSearch?.('');
    onFilter?.({ from: thirtyDaysAgoString(), to: todayDateString(), highCostOnly: false, hdmOnly: false });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* Search with @user mention dropdown */}
        <div className="relative flex-1 min-w-48" ref={searchWrapRef}>
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={searchText}
            onFocus={() => {
              if (searchText.trimStart().startsWith('@') && names.length > 0) setMentionOpen(true);
            }}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder={`Search ${tabName} by ${urnLabel}, Patient, or @user...`}
            className="w-full pl-9 pr-8 py-2 border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => handleSearch('')}
              title="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs cursor-pointer"
            >
              ✕
            </button>
          )}

          {mentionOpen && filteredNames.length > 0 && (
            <div className="absolute z-40 mt-1 left-0 right-0 bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-xl shadow-xl py-1 max-h-56 overflow-y-auto">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-[#2D3E44]/60">
                Filter by user
              </div>
              {filteredNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => handleSelectMention(name)}
                  className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/40 hover:text-teal-600 dark:hover:text-[#00C7B7] transition flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-teal-500 font-mono font-bold">@</span>
                  <span>{name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* High Cost & HDM quick toggle pills */}
        {showHighCostFilter && (
          <>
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
            <button
              type="button"
              onClick={handleToggleHdm}
              className={`px-3 py-2 text-xs rounded-lg border transition cursor-pointer flex items-center gap-1.5 ${
                hdmOnly
                  ? 'bg-sky-500/10 border-sky-500/40 text-sky-600 dark:text-sky-400 font-semibold'
                  : 'bg-white dark:bg-[#18282E] border-slate-300 dark:border-[#2D3E44] text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#22353D]'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${hdmOnly ? 'bg-sky-500' : 'bg-slate-400'}`} />
              <span>HDM Only</span>
            </button>
          </>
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
