import { useState, useEffect } from 'react';
import { formatDate, thirtyDaysAgoString, todayDateString } from '../utils/dateHelpers';

export default function TabAdminAnalytics({ names = [], branchId = '' }) {
  const [fromDate, setFromDate] = useState(thirtyDaysAgoString());
  const [toDate, setToDate] = useState(todayDateString());
  const [selectedUser, setSelectedUser] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showCancellationReasons, setShowCancellationReasons] = useState(false);
  const [showDailyTimeline, setShowDailyTimeline] = useState(false);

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
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Claims Entered</span>
              <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{data.summary.totalClaims}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.highCostCount} high-cost</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Claims Resolved</span>
              <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">{data.summary.resolvedClaims}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.totalResolvedActions} actions</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Resolution Rate</span>
              <div className="text-2xl font-bold font-mono text-[#00C7B7]">{data.summary.resolutionRate}%</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.pendingClaims} pending</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Turnaround Time (TAT)</span>
              <div className="text-2xl font-bold font-mono text-amber-500">
                {data.summary.avgTatHours !== null ? `${data.summary.avgTatHours}h` : '—'}
              </div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Avg time to resolution</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Transactions</span>
              <div className="text-2xl font-bold font-mono text-indigo-500">{data.summary.totalTransactions || 0}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.closedTransactions || 0} archived</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Pending Stocks</span>
              <div className="text-2xl font-bold font-mono text-teal-600 dark:text-[#00C7B7]">{data.summary.totalPendingStocks || 0}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{data.summary.totalAcknowledgedStocks || 0} acknowledged</span>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] shadow-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">Cancelled Deliveries</span>
              <div className="text-2xl font-bold font-mono text-orange-500">{(data.summary.totalCancelledActive || 0) + (data.summary.totalClaimedDeliveries || 0)}</div>
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                {data.summary.totalCancelledActive || 0} active · {data.summary.totalClaimedDeliveries || 0} claimed
              </span>
              {data.summary.totalCancelledValue > 0 && (
                <span className="text-[10px] text-orange-400 mt-0.5 block">
                  Value: {data.summary.totalCancelledValue} · {data.summary.deliveryRecoveryRate || 0}% recovered
                </span>
              )}
            </div>
          </div>

          {/* Branch Comparison Breakdown */}
          {data.branches && data.branches.length > 0 && (
            <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#2D3E44] flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Branch Comparison & Performance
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
                      <th className="py-3 px-4 text-center">Resolution Rate</th>
                      <th className="py-3 px-4 text-center">Transactions</th>
                      <th className="py-3 px-4 text-center">Stocks</th>
                      <th className="py-3 px-4 text-center">Cancelled</th>
                      <th className="py-3 px-4 text-center">Claimed</th>
                      <th className="py-3 px-4 text-center">Avg TAT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                    {data.branches.map((b, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{b.branch}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-800 dark:text-slate-200">{b.claimsCreated}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">{b.claimsResolved}</td>
                        <td className="py-3 px-4 text-center font-mono text-amber-600 dark:text-amber-400">{b.claimsPending}</td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono font-bold text-[#00C7B7]">{b.resolutionRate}%</span>
                            <div className="w-16 h-1.5 bg-slate-200 dark:bg-[#0E1E25] rounded-full overflow-hidden">
                              <div className="h-full bg-[#00C7B7] rounded-full" style={{ width: `${b.resolutionRate}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-indigo-500">{b.transactionsCount || 0}</td>
                        <td className="py-3 px-4 text-center font-mono text-teal-600 dark:text-[#00C7B7]">{b.stocksCount || 0}</td>
                        <td className="py-3 px-4 text-center font-mono text-orange-500">{b.cancelledCount || 0}</td>
                        <td className="py-3 px-4 text-center font-mono text-emerald-500">{b.claimedCount || 0}</td>
                        <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                          {b.avgTatHours ? `${b.avgTatHours}h` : '—'}
                        </td>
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
                Pharmacist Productivity & Activity Leaderboard
              </h3>
              <span className="text-[11px] font-mono text-slate-400">{data.users.length} members active</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Pharmacist / Staff</th>
                    <th className="py-3 px-4 text-center">Total Activity</th>
                    <th className="py-3 px-4 text-center">Claims Entered</th>
                    <th className="py-3 px-4 text-center">Claims Resolved</th>
                    <th className="py-3 px-4 text-center">Follow-ups Logged</th>
                    <th className="py-3 px-4 text-center">Transactions (Add / Close)</th>
                    <th className="py-3 px-4 text-center">Pending Stocks (Log / Ack)</th>
                    <th className="py-3 px-4 text-center">Deliveries (Log / Claim)</th>
                    <th className="py-3 px-4 text-center">Avg Resolution TAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                  {data.users.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">No staff activity recorded in this date range</td>
                    </tr>
                  ) : (
                    data.users.map((u, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-teal-500/10 text-teal-600 dark:text-[#00C7B7] flex items-center justify-center font-mono text-[10px] font-bold">
                            {i + 1}
                          </span>
                          <span>{u.user}</span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold">
                          <span className="px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-600 dark:text-[#00C7B7] border border-teal-500/20">
                            {u.totalActivities}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          {u.claimsCreated}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {u.claimsResolved}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                          {u.statusUpdates}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-indigo-500">
                          {u.transactionsLogged || 0} / {u.transactionsClosed || 0}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-teal-600 dark:text-[#00C7B7]">
                          {u.stocksLogged || 0} / {u.stocksAcknowledged || 0}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-orange-500">
                          {u.cancelledLogged || 0} / {u.deliveriesClaimed || 0}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                          {u.avgTatHours ? `${u.avgTatHours}h` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top Cancellation Reasons Breakdown */}
          {data.cancelledReasons && data.cancelledReasons.length > 0 && (
            <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setShowCancellationReasons((prev) => !prev)}
                className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50/60 dark:hover:bg-[#22353D]/40 transition cursor-pointer"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Top Cancellation Reasons
                </h3>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-400">{data.cancelledReasons.length} reasons</span>
                  <span className="text-[10px] text-slate-400">{showCancellationReasons ? '▴' : '▾'}</span>
                </div>
              </button>
              {showCancellationReasons && (
                <div className="overflow-x-auto border-t border-slate-200 dark:border-[#2D3E44]">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Reason</th>
                        <th className="py-3 px-4 text-center">Count</th>
                        <th className="py-3 px-4 text-center">Total Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                      {data.cancelledReasons.map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                          <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-slate-200">{r.reason || '—'}</td>
                          <td className="py-2.5 px-4 text-center font-mono font-bold text-orange-500">{r.count}</td>
                          <td className="py-2.5 px-4 text-center font-mono text-slate-600 dark:text-slate-300">{r.totalAmount ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Operational Peak Volume Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Hourly Distribution */}
            {data.hourlyVolume && (
              <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-4 shadow-xs">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-3">
                  Peak Hours Distribution (Activity by Time of Day)
                </h3>
                <div className="flex items-end gap-1 h-32 pt-6 px-1">
                  {(() => {
                    const maxCount = Math.max(1, ...data.hourlyVolume.map((h) => h.count));
                    return data.hourlyVolume.map((h) => {
                      const heightPercent = Math.round((h.count / maxCount) * 100);
                      return (
                        <div key={h.hour} className="flex-1 flex flex-col items-center gap-1 group relative">
                          <div className="w-full bg-slate-100 dark:bg-[#0E1E25] rounded-t flex items-end justify-center h-24">
                            <div
                              style={{ height: `${heightPercent}%` }}
                              className={`w-full rounded-t transition-all ${
                                h.count > 0 ? 'bg-teal-500 hover:bg-teal-400' : 'bg-transparent'
                              }`}
                              title={`${h.hour}:00 - ${h.count} actions`}
                            />
                          </div>
                          <span className="text-[9px] font-mono text-slate-400">{h.hour % 3 === 0 ? `${h.hour}h` : ''}</span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {/* Day of Week Distribution */}
            {data.dayOfWeekVolume && (
              <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-4 shadow-xs">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-3">
                  Day of the Week Workload
                </h3>
                <div className="grid grid-cols-7 gap-2 h-32 items-end pt-6">
                  {(() => {
                    const maxCount = Math.max(1, ...data.dayOfWeekVolume.map((d) => d.count));
                    return data.dayOfWeekVolume.map((d) => {
                      const heightPercent = Math.round((d.count / maxCount) * 100);
                      return (
                        <div key={d.day} className="flex flex-col items-center gap-1">
                          <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">{d.count}</span>
                          <div className="w-full bg-slate-100 dark:bg-[#0E1E25] rounded-t flex items-end justify-center h-20">
                            <div
                              style={{ height: `${heightPercent}%` }}
                              className="w-full bg-[#00C7B7] rounded-t transition-all"
                            />
                          </div>
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{d.day}</span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}
          </div>

          {/* Daily Progress Timeline */}
          <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => setShowDailyTimeline((prev) => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50/60 dark:hover:bg-[#22353D]/40 transition cursor-pointer"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Daily Output & Progress Timeline
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400">{data.dailyTrend.length} days</span>
                <span className="text-[10px] text-slate-400">{showDailyTimeline ? '▴' : '▾'}</span>
              </div>
            </button>
            {showDailyTimeline && (
              <div className="overflow-x-auto border-t border-slate-200 dark:border-[#2D3E44]">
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
            )}
          </div>
        </>
      )}
    </div>
  );
}
