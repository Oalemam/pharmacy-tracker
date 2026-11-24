import { useState, useEffect, useMemo } from 'react';
import SearchFilterBar from './SearchFilterBar';
import ExportExcelButton from './ExportExcelButton';
import { formatDateTime } from '../utils/dateHelpers';
import { exportAuditLogToExcel } from '../utils/exportExcel';

export default function TabAdminAuditLog({ onOpenHistory, names = [], onRefreshNames }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [dateFilter, setDateFilter] = useState(null);

  // Staff usernames management
  const [newStaffName, setNewStaffName] = useState('');
  const [addingStaff, setAddingStaff] = useState(false);
  const [staffError, setStaffError] = useState('');

  // Presets management
  const [presets, setPresets] = useState([]);
  const [newPresetLabel, setNewPresetLabel] = useState('');

  const fetchLog = async (params = {}) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (params.from) sp.set('from', params.from);
      if (params.to) sp.set('to', params.to);
      if (searchText) sp.set('search', searchText);
      const res = await fetch(`/api/audit-log?${sp}`, { credentials: 'include' });
      if (res.ok) setEntries(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPresets = async () => {
    try {
      const res = await fetch('/api/presets', { credentials: 'include' });
      if (res.ok) setPresets(await res.json());
    } catch {}
  };

  useEffect(() => { fetchLog(); fetchPresets(); }, []);

  const handleFilter = (filter) => {
    setDateFilter(filter);
    fetchLog({ from: filter.from, to: filter.to });
  };

  const filteredEntries = useMemo(() => {
    if (!searchText) return entries;
    const q = searchText.toLowerCase();
    return entries.filter(
      (e) =>
        e.urn?.toLowerCase().includes(q) ||
        e.user_name?.toLowerCase().includes(q) ||
        e.detail?.toLowerCase().includes(q) ||
        e.type?.toLowerCase().includes(q)
    );
  }, [entries, searchText]);

  const handleAddPreset = async () => {
    if (!newPresetLabel.trim()) return;
    await fetch('/api/presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ label: newPresetLabel.trim() }),
    });
    setNewPresetLabel('');
    await fetchPresets();
  };

  const handleDeletePreset = async (id) => {
    await fetch(`/api/presets?id=${id}`, { method: 'DELETE', credentials: 'include' });
    await fetchPresets();
  };

  const handleMovePreset = async (id, direction) => {
    const idx = presets.findIndex((p) => p.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= presets.length) return;

    const a = presets[idx];
    const b = presets[swapIdx];
    await Promise.all([
      fetch(`/api/presets?id=${a.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ sort_order: b.sort_order }) }),
      fetch(`/api/presets?id=${b.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ sort_order: a.sort_order }) }),
    ]);
    await fetchPresets();
  };

  const handleAddStaff = async () => {
    const trimmed = newStaffName.trim();
    if (!trimmed) return;
    setAddingStaff(true);
    setStaffError('');
    try {
      const res = await fetch('/api/names', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: trimmed }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to add username');
      }
      setNewStaffName('');
      onRefreshNames?.();
    } catch (err) {
      setStaffError(err.message);
    } finally {
      setAddingStaff(false);
    }
  };

  const handleDeleteStaff = async (nameToDelete) => {
    if (!confirm(`Remove "${nameToDelete}" from the authorized usernames list?`)) return;
    try {
      const res = await fetch(`/api/names?name=${encodeURIComponent(nameToDelete)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete username');
      }
      onRefreshNames?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleExport = async (from, to) => {
    const sp = new URLSearchParams({ from, to });
    const res = await fetch(`/api/audit-log?${sp}`, { credentials: 'include' });
    const data = await res.json();
    exportAuditLogToExcel(data, from, to);
  };

  const getActionBadge = (type) => {
    const colors = {
      'Status Update': 'bg-teal-500/10 text-teal-600 dark:text-[#00C7B7]',
      'Created': 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      'Resolved': 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      'Unresolved': 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      'Attachment added': 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
      'Attachment removed': 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      'Transaction Created': 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    };
    return colors[type] || 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
  };

  return (
    <div className="space-y-6">
      {/* Staff Usernames Management (Admin-only privilege) */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Manage Authorized Usernames
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Only usernames listed here will appear in the dropdown menu across all forms.
            </p>
          </div>
          <span className="text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-full bg-teal-500/10 text-teal-600 dark:text-[#00C7B7] border border-teal-500/20">
            {names.length} Authorized Users
          </span>
        </div>

        {names.length === 0 ? (
          <div className="text-xs text-slate-400 italic py-2">
            No authorized usernames registered yet. Add staff below to populate the dropdown.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {names.map((name) => (
              <div
                key={name}
                className="inline-flex items-center gap-1.5 bg-slate-50 dark:bg-[#0E1E25] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2D3E44] text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <span>{name}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteStaff(name)}
                  className="p-0.5 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                  title={`Remove ${name}`}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 mt-3.5 max-w-md">
          <input
            type="text"
            value={newStaffName}
            onChange={(e) => {
              setNewStaffName(e.target.value);
              if (staffError) setStaffError('');
            }}
            placeholder="New staff username..."
            className="flex-1 border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            onKeyDown={(e) => { if (e.key === 'Enter') handleAddStaff(); }}
          />
          <button
            onClick={handleAddStaff}
            disabled={!newStaffName.trim() || addingStaff}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-50 transition cursor-pointer"
          >
            {addingStaff ? 'Adding...' : 'Add Username'}
          </button>
        </div>
        {staffError && (
          <p className="text-[11px] text-rose-500 mt-1.5 font-medium">{staffError}</p>
        )}
      </div>

      {/* Presets Management Section */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
          Configure Quick Presets
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {presets.map((p, i) => (
            <div key={p.id} className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0E1E25] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2D3E44]">
              <span className="text-xs text-slate-800 dark:text-slate-200 truncate flex-1">{p.label}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => handleMovePreset(p.id, 'up')} disabled={i === 0} className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer">▲</button>
                <button onClick={() => handleMovePreset(p.id, 'down')} disabled={i === presets.length - 1} className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer">▼</button>
                <button onClick={() => handleDeletePreset(p.id)} className="p-0.5 text-slate-400 hover:text-rose-500 cursor-pointer">✕</button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-3 max-w-md">
          <input
            type="text"
            value={newPresetLabel}
            onChange={(e) => setNewPresetLabel(e.target.value)}
            placeholder="Add new preset status..."
            className="flex-1 border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            onKeyDown={(e) => { if (e.key === 'Enter') handleAddPreset(); }}
          />
          <button onClick={handleAddPreset} disabled={!newPresetLabel.trim()} className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-50 transition cursor-pointer">
            Add
          </button>
        </div>
      </div>

      {/* Audit Log */}
      <SearchFilterBar onSearch={setSearchText} onFilter={handleFilter} tabName="Audit Log">
        <ExportExcelButton onExport={handleExport} tabName="Audit Log" />
      </SearchFilterBar>

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">Loading audit entries...</div>
      ) : filteredEntries.length === 0 ? (
        <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-[#2D3E44] rounded-2xl">
          No audit log entries found
        </div>
      ) : (
        <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4 w-44">Timestamp</th>
                  <th className="py-3 px-4 w-32">User</th>
                  <th className="py-3 px-3 w-20">Role</th>
                  <th className="py-3 px-4 w-36">Action</th>
                  <th className="py-3 px-4 w-28 font-mono">URN</th>
                  <th className="py-3 px-4">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                {filteredEntries.map((entry, i) => (
                  <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-[#22353D]/40 transition">
                    <td className="py-2.5 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{formatDateTime(entry.timestamp)}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">{entry.user_name}</td>
                    <td className="py-2.5 px-3">
                      <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${entry.role === 'admin' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>{entry.role}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${getActionBadge(entry.type)}`}>{entry.type}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono">
                      <button onClick={() => onOpenHistory?.(entry.urn)} className="font-bold text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer">{entry.urn}</button>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 truncate max-w-sm">{entry.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
