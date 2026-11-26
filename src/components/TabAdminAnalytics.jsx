import { useState, useEffect } from 'react';
import { formatDate, thirtyDaysAgoString, todayDateString } from '../utils/dateHelpers';

export default function TabAdminAnalytics({ names = [], branchId = '' }) {
  const [fromDate, setFromDate] = useState(thirtyDaysAgoString());
  const [toDate, setToDate] = useState(todayDateString());
  const [selectedUser, setSelectedUser] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (fromDate) sp.set('from', fromDate);
      if (toDate) sp.set('to', toDate);
      if (selectedUser) sp.set('user', selectedUser);
      if (branchId) sp.set('branch_id', branchId);

      const res = await fetch(`/api/analytics?${sp}`, { credentials: 'include' });
      if (res.ok) {
        setData(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [fromDate, toDate, selectedUser, branchId]);

  return (
    <div className="space-y-6">
      {/* Filter / Scope Toolbar */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-4 shadow-xs flex flex-wrap items-end gap-3 justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">Filter by Staff / User</label>
            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="">All Staff Members</option>
              {names.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={fetchStats}
          className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg transition cursor-pointer"
        >
          Refresh Statistics
        </button>
      </div>

      {loading ? (
        <div className="text-center py-16 text-slate-400 text-xs">Computing performance statistics...</div>
      ) : !data ? (
        <div className="text-center py-16 text-slate-400 text-xs">No analytics data available</div>
      ) : (
        <>
          {/* Key Metric KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Claims Entered</span>
              <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{data.summary.totalClaims}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.highCostCount} high-cost flagged</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Claims Resolved</span>
              <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">{data.summary.resolvedClaims}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.totalResolvedActions} total resolution actions</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Resolution Rate</span>
              <div className="text-2xl font-bold font-mono text-[#00C7B7]">{data.summary.resolutionRate}%</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.pendingClaims} currently awaiting action</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Follow-ups & Updates</span>
              <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{data.summary.totalStatusUpdates}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Status notes logged</span>
            </div>
          </div>

          {/* Branch Comparison Breakdown */}
          {data.branches && data.branches.length > 0 && (
            <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#2D3E44] flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Branch Comparison
                </h3>
                <span className="text-[11px] font-mono text-slate-400">{data.branches.length} branches</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4 text-center">Claims Entered</th>
                      <th className="py-3 px-4 text-center">Resolved</th>
                      <th className="py-3 px-4 text-center">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                    {data.branches.map((b, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{b.branch}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-800 dark:text-slate-200">{b.claimsCreated}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">{b.claimsResolved}</td>
                        <td className="py-3 px-4 text-center font-mono text-amber-600 dark:text-amber-400">{b.claimsPending}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* User Performance Breakdown Table */}
          <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#2D3E44] flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Staff Activity & Productivity Breakdown
              </h3>
              <span className="text-[11px] font-mono text-slate-400">{data.users.length} members active</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4 text-center">Claims Registered</th>
                    <th className="py-3 px-4 text-center">High Cost Filed</th>
                    <th className="py-3 px-4 text-center">Claims Resolved</th>
                    <th className="py-3 px-4 text-center">Status Notes Logged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                  {data.users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">No staff activity recorded in this date range</td>
                    </tr>
                  ) : (
                    data.users.map((u, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          👤 {u.user}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          {u.claimsCreated}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-rose-600 dark:text-rose-400">
                          {u.highCostCreated}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {u.claimsResolved}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                          {u.statusUpdates}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Daily Progress Timeline */}
          <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#2D3E44]">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Daily Output & Progress Timeline
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-center">New Claims Filed</th>
                    <th className="py-3 px-4 text-center">Claims Resolved</th>
                    <th className="py-3 px-4">Net Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                  {data.dailyTrend.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">No activity recorded</td>
                    </tr>
                  ) : (
                    data.dailyTrend.map((d, i) => {
                      const net = d.resolved - d.created;
                      return (
                        <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                          <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">{formatDate(d.date)}</td>
                          <td className="py-2.5 px-4 text-center font-mono font-medium">{d.created}</td>
                          <td className="py-2.5 px-4 text-center font-mono font-medium text-emerald-600 dark:text-emerald-400">{d.resolved}</td>
                          <td className="py-2.5 px-4 font-mono">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              net > 0
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : net < 0
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                : 'bg-slate-100 dark:bg-[#0E1E25] text-slate-500'
                            }`}>
                              {net > 0 ? `+${net} cleared` : net < 0 ? `${Math.abs(net)} added` : 'Balanced'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
