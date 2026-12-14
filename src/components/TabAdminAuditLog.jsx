import { useState, useEffect, useMemo } from 'react';
import SearchFilterBar from './SearchFilterBar';
import ExportExcelButton from './ExportExcelButton';
import { formatDateTime } from '../utils/dateHelpers';
import { exportAuditLogToExcel } from '../utils/exportExcel';
import { useUrnLabel } from '../hooks/useUrnLabel';
import { matchesNormalizedSearch } from '../utils/searchHelpers';
import { invalidatePresetsCache } from './QuickStatusPresets';
import {
  DEFAULT_CLAIM_FILTERS,
  FILTER_COLOR_OPTIONS,
  getFilterColorStyle,
} from '../utils/claimFilters';

export default function TabAdminAuditLog({
  onOpenHistory,
  staffUsers = [],
  branches = [],
  branchId = '',
  tabConfig = [],
  onUpdateTabConfig,
  claimFilters = DEFAULT_CLAIM_FILTERS,
  onUpdateClaimFilters,
  showCommentEmojis = true,
  onToggleCommentEmojis,
  onAddName,
  onUpdateNameBranches,
  onDeleteName,
  onAddBranch,
  onRenameBranch,
  onDeleteBranch,
}) {
  const urnLabel = useUrnLabel();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');

  // Tab config editing
  const [editingTabKey, setEditingTabKey] = useState(null);
  const [editingTabLabel, setEditingTabLabel] = useState('');

  // Branch management
  const [newBranchName, setNewBranchName] = useState('');
  const [addingBranch, setAddingBranch] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null); // { id, name }

  // Staff usernames management (collapsible per branch)
  const [openBranchGroups, setOpenBranchGroups] = useState({});
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffBranchIds, setNewStaffBranchIds] = useState([]);
  const [editingStaff, setEditingStaff] = useState(null);
  const [addingStaff, setAddingStaff] = useState(false);
  const [staffError, setStaffError] = useState('');

  // Presets management
  const [presets, setPresets] = useState([]);
  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [editingPreset, setEditingPreset] = useState(null); // { id, label }

  // Claim filters management
  const [newFilterLabel, setNewFilterLabel] = useState('');
  const [newFilterColor, setNewFilterColor] = useState('teal');
  const [editingFilter, setEditingFilter] = useState(null); // { key, label }
  const [savingFilter, setSavingFilter] = useState(false);

  // Audit log entries collapsible state
  const [showAuditEntries, setShowAuditEntries] = useState(false);

  const fetchLog = async (params = {}) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (params.from) sp.set('from', params.from);
      if (params.to) sp.set('to', params.to);
      if (searchText) sp.set('search', searchText);
      if (branchId) sp.set('branch_id', branchId);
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

  useEffect(() => { fetchLog(); fetchPresets(); }, [branchId]);

  const handleFilter = (filter) => {
    fetchLog({ from: filter.from, to: filter.to });
  };

  const filteredEntries = useMemo(() => {
    if (!searchText) return entries;
    return entries.filter((e) =>
      matchesNormalizedSearch(searchText, [e.urn, e.user_name, e.detail, e.type])
    );
  }, [entries, searchText]);

  // Tab config handlers
  const handleToggleTabVisibility = async (tabKey) => {
    const next = tabConfig.map((t) => (t.key === tabKey ? { ...t, hidden: !t.hidden } : t));
    if (next.every((t) => t.hidden)) {
      alert('At least one tab must remain visible');
      return;
    }
    try { await onUpdateTabConfig?.(next); } catch (err) { alert(err.message); }
  };

  const handleMoveTab = async (idx, dir) => {
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= tabConfig.length) return;
    const next = [...tabConfig];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    try { await onUpdateTabConfig?.(next); } catch (err) { alert(err.message); }
  };

  const handleSaveTabLabel = async (key) => {
    const trimmed = editingTabLabel.trim();
    if (!trimmed) return;
    const next = tabConfig.map((t) => (t.key === key ? { ...t, label: trimmed } : t));
    try {
      await onUpdateTabConfig?.(next);
      setEditingTabKey(null);
    } catch (err) {
      alert(err.message);
    }
  };

  // Preset handlers
  const handleAddPreset = async () => {
    if (!newPresetLabel.trim()) return;
    await fetch('/api/presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ label: newPresetLabel.trim() }),
    });
    setNewPresetLabel('');
    invalidatePresetsCache();
    await fetchPresets();
  };

  const handleSavePresetLabel = async () => {
    if (!editingPreset || !editingPreset.label.trim()) return;
    await fetch(`/api/presets?id=${editingPreset.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ label: editingPreset.label.trim() }),
    });
    setEditingPreset(null);
    invalidatePresetsCache();
    await fetchPresets();
  };

  const handleDeletePreset = async (id) => {
    await fetch(`/api/presets?id=${id}`, { method: 'DELETE', credentials: 'include' });
    invalidatePresetsCache();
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
    invalidatePresetsCache();
    await fetchPresets();
  };

  // Claim filters handlers
  const handleAddClaimFilter = async () => {
    const trimmed = newFilterLabel.trim();
    if (!trimmed) return;
    if (claimFilters.some((f) => f.label.toLowerCase() === trimmed.toLowerCase())) {
      alert('A filter with that name already exists');
      return;
    }
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const key = `${slug || 'filter'}_${Date.now().toString(36)}`;
    const next = [...claimFilters, { key, label: trimmed, color: newFilterColor, builtin: false }];
    setSavingFilter(true);
    try {
      await onUpdateClaimFilters?.(next);
      setNewFilterLabel('');
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingFilter(false);
    }
  };

  const handleSaveFilterLabel = async () => {
    if (!editingFilter) return;
    const trimmed = editingFilter.label.trim();
    if (!trimmed) return;
    const next = claimFilters.map((f) => (f.key === editingFilter.key ? { ...f, label: trimmed } : f));
    setSavingFilter(true);
    try {
      await onUpdateClaimFilters?.(next);
      setEditingFilter(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingFilter(false);
    }
  };

  const handleDeleteClaimFilter = async (key) => {
    const target = claimFilters.find((f) => f.key === key);
    if (!target || target.builtin) return;
    if (!confirm(`Delete filter "${target.label}"?`)) return;
    const next = claimFilters.filter((f) => f.key !== key);
    setSavingFilter(true);
    try {
      await onUpdateClaimFilters?.(next);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingFilter(false);
    }
  };

  // Branch handlers
  const handleAddBranch = async () => {
    const trimmed = newBranchName.trim();
    if (!trimmed) return;
    setAddingBranch(true);
    try {
      await onAddBranch?.(trimmed);
      setNewBranchName('');
    } catch (err) {
      alert(err.message);
    } finally {
      setAddingBranch(false);
    }
  };

  const handleSaveBranchName = async () => {
    if (!editingBranch || !editingBranch.name.trim()) return;
    try {
      await onRenameBranch?.(editingBranch.id, editingBranch.name.trim());
      setEditingBranch(null);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteBranch = async (branch) => {
    if (!confirm(`Delete branch "${branch.name}"? Existing records in this branch will lose their branch tag.`)) return;
    try { await onDeleteBranch?.(branch.id); } catch (err) { alert(err.message); }
  };

  // Staff handlers
  const toggleNewStaffBranch = (id) => {
    setNewStaffBranchIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const handleAddStaff = async () => {
    const trimmed = newStaffName.trim();
    if (!trimmed) return;
    setAddingStaff(true);
    setStaffError('');
    try {
      await onAddName?.(trimmed, newStaffBranchIds);
      setNewStaffName('');
      setNewStaffBranchIds([]);
    } catch (err) {
      setStaffError(err.message);
    } finally {
      setAddingStaff(false);
    }
  };

  const handleSaveStaffBranches = async () => {
    if (!editingStaff) return;
    try {
      await onUpdateNameBranches?.(editingStaff.name, editingStaff.branch_ids);
      setEditingStaff(null);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteStaff = async (nameToDelete) => {
    if (!confirm(`Remove "${nameToDelete}" from the authorized usernames list?`)) return;
    try { await onDeleteName?.(nameToDelete); } catch (err) { alert(err.message); }
  };

  const handleExport = async (from, to) => {
    const sp = new URLSearchParams({ from, to });
    const res = await fetch(`/api/audit-log?${sp}`, { credentials: 'include' });
    const data = await res.json();
    exportAuditLogToExcel(data, from, to, urnLabel);
  };

  const getActionBadge = (type) => {
    const colors = {
      'Status Update': 'bg-teal-500/10 text-teal-600 dark:text-[#00C7B7]',
      'Created': 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      'Resolved': 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      'Unresolved': 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      'Transaction Created': 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
      'Stock Available': 'bg-teal-500/10 text-teal-600 dark:text-[#00C7B7]',
      'Stock Logged': 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
      'Stock Acknowledged': 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    };
    return colors[type] || 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
  };

  // Group staffUsers by branch + Unassigned ("All Branches")
  const branchGroups = useMemo(() => {
    const groups = branches.map((b) => ({
      key: `branch-${b.id}`,
      label: b.name,
      users: staffUsers.filter((su) => Array.isArray(su.branch_ids) && su.branch_ids.map(Number).includes(b.id)),
    }));
    groups.push({
      key: 'all-branches',
      label: 'All Branches (Unassigned)',
      users: staffUsers.filter((su) => !Array.isArray(su.branch_ids) || su.branch_ids.length === 0),
    });
    return groups;
  }, [branches, staffUsers]);

  const toggleGroup = (key) => {
    setOpenBranchGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderStaffRow = (su, groupKey) => {
    const bIds = Array.isArray(su.branch_ids) ? su.branch_ids.map(Number) : [];
    const isEditing = editingStaff?.name === su.name && editingStaff?.groupKey === groupKey;
    return (
      <div key={`${groupKey}-${su.name}`} className="bg-slate-50 dark:bg-[#0E1E25] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2D3E44] text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-800 dark:text-slate-200">{su.name}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingStaff(isEditing ? null : { name: su.name, branch_ids: bIds, groupKey })}
              className="text-[11px] text-teal-600 dark:text-[#00C7B7] hover:underline cursor-pointer"
            >
              {isEditing ? 'Cancel' : 'Edit Branches'}
            </button>
            <button
              type="button"
              onClick={() => handleDeleteStaff(su.name)}
              className="p-0.5 text-slate-400 hover:text-rose-500 transition cursor-pointer"
              title={`Remove ${su.name}`}
            >
              ✕
            </button>
          </div>
        </div>
        {isEditing && (
          <div className="mt-2 pt-2 border-t border-slate-200 dark:border-[#2D3E44] flex flex-wrap items-center gap-3">
            {branches.map((b) => (
              <label key={b.id} className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingStaff.branch_ids.includes(b.id)}
                  onChange={() =>
                    setEditingStaff((prev) => ({
                      ...prev,
                      branch_ids: prev.branch_ids.includes(b.id)
                        ? prev.branch_ids.filter((x) => x !== b.id)
                        : [...prev.branch_ids, b.id],
                    }))
                  }
                  className="accent-teal-600"
                />
                <span>{b.name}</span>
              </label>
            ))}
            <button
              type="button"
              onClick={handleSaveStaffBranches}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#00C7B7] text-slate-950 rounded-md cursor-pointer"
            >
              Save
            </button>
            <span className="text-[10px] text-slate-400">(Uncheck all = All Branches)</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Visible Tabs: Rename, Reorder, Show/Hide */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Visible Tabs & Order
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Show/hide tabs, rename them, or reorder them for your chain.
            </p>
          </div>
          {onToggleCommentEmojis && (
            <button
              type="button"
              onClick={async () => {
                try { await onToggleCommentEmojis(); } catch (err) { alert(err.message); }
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                showCommentEmojis
                  ? 'border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-[#00C7B7]'
                  : 'border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-500'
              }`}
              title="Allow or hide the emoji picker icon in comment & update fields"
            >
              <span>😊</span>
              <span>Comment Emojis: {showCommentEmojis ? 'Visible' : 'Hidden'}</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {tabConfig.map((t, idx) => {
            const visible = !t.hidden;
            const isEditing = editingTabKey === t.key;
            return (
              <div
                key={t.key}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition ${
                  visible
                    ? 'bg-teal-500/5 border-teal-500/30 text-slate-800 dark:text-slate-100'
                    : 'bg-slate-50 dark:bg-[#0E1E25] border-slate-200 dark:border-[#2D3E44] text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={visible}
                    onChange={() => handleToggleTabVisibility(t.key)}
                    className="accent-teal-600 shrink-0 cursor-pointer"
                  />
                  {isEditing ? (
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <input
                        type="text"
                        value={editingTabLabel}
                        onChange={(e) => setEditingTabLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveTabLabel(t.key);
                          if (e.key === 'Escape') setEditingTabKey(null);
                        }}
                        className="w-full min-w-0 px-1.5 py-0.5 text-xs border border-teal-500 rounded bg-white dark:bg-[#0E1E25] text-slate-900 dark:text-white focus:outline-none"
                        autoFocus
                      />
                      <button type="button" onClick={() => handleSaveTabLabel(t.key)} className="text-[10px] font-semibold text-teal-600 dark:text-[#00C7B7] cursor-pointer">✓</button>
                      <button type="button" onClick={() => setEditingTabKey(null)} className="text-[10px] text-slate-400 cursor-pointer">✕</button>
                    </div>
                  ) : (
                    <span className="truncate font-medium">{t.label}</span>
                  )}
                </div>
                {!isEditing && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => { setEditingTabKey(t.key); setEditingTabLabel(t.label); }} className="p-0.5 text-slate-400 hover:text-teal-500 cursor-pointer" title="Rename tab">✎</button>
                    <button type="button" onClick={() => handleMoveTab(idx, 'up')} disabled={idx === 0} className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer">▲</button>
                    <button type="button" onClick={() => handleMoveTab(idx, 'down')} disabled={idx === tabConfig.length - 1} className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer">▼</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Manage Branches Section */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Manage Chain Branches
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Add, rename, or remove branches in your pharmacy chain.
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-400">{branches.length} branches</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {branches.map((b) => {
            const isEditing = editingBranch?.id === b.id;
            return (
              <div key={b.id} className="inline-flex items-center gap-1.5 bg-slate-50 dark:bg-[#0E1E25] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2D3E44] text-xs font-medium text-slate-800 dark:text-slate-200">
                {isEditing ? (
                  <>
                    <input
                      type="text"
                      value={editingBranch.name}
                      onChange={(e) => setEditingBranch((prev) => ({ ...prev, name: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveBranchName();
                        if (e.key === 'Escape') setEditingBranch(null);
                      }}
                      className="w-28 px-1.5 py-0.5 text-xs border border-teal-500 rounded bg-white dark:bg-[#18282E] focus:outline-none"
                      autoFocus
                    />
                    <button type="button" onClick={handleSaveBranchName} className="text-[11px] text-teal-600 dark:text-[#00C7B7] font-bold cursor-pointer">✓</button>
                    <button type="button" onClick={() => setEditingBranch(null)} className="text-[11px] text-slate-400 cursor-pointer">✕</button>
                  </>
                ) : (
                  <>
                    <span>{b.name}</span>
                    <button
                      type="button"
                      onClick={() => setEditingBranch({ id: b.id, name: b.name })}
                      className="p-0.5 text-slate-400 hover:text-teal-500 transition cursor-pointer"
                      title={`Rename ${b.name}`}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBranch(b)}
                      className="p-0.5 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                      title={`Delete ${b.name}`}
                    >
                      ✕
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex gap-2 mt-3 max-w-md">
          <input
            type="text"
            value={newBranchName}
            onChange={(e) => setNewBranchName(e.target.value)}
            placeholder="New branch name..."
            className="flex-1 border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            onKeyDown={(e) => { if (e.key === 'Enter') handleAddBranch(); }}
          />
          <button
            onClick={handleAddBranch}
            disabled={!newBranchName.trim() || addingBranch}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-50 transition cursor-pointer"
          >
            {addingBranch ? 'Adding...' : 'Add Branch'}
          </button>
        </div>
      </div>

      {/* Staff Usernames Management (Collapsible per branch) */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Manage Authorized Usernames & Branch Access
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Grouped per branch. Click a branch to expand or collapse its assigned staff.
            </p>
          </div>
          <span className="text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-full bg-teal-500/10 text-teal-600 dark:text-[#00C7B7] border border-teal-500/20">
            {staffUsers.length} Authorized Users
          </span>
        </div>

        {staffUsers.length === 0 ? (
          <div className="text-xs text-slate-400 italic py-2">
            No authorized usernames registered yet. Add staff below to populate the dropdown.
          </div>
        ) : (
          <div className="space-y-2">
            {branchGroups.map((group) => {
              const isOpen = !!openBranchGroups[group.key];
              return (
                <div key={group.key} className="border border-slate-200 dark:border-[#2D3E44] rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="w-full px-3.5 py-2.5 bg-slate-50/75 dark:bg-[#0E1E25]/60 hover:bg-slate-100/75 dark:hover:bg-[#22353D]/50 transition flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span>{group.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-200 dark:bg-[#18282E] text-slate-600 dark:text-slate-300">
                        {group.users.length}
                      </span>
                      <span className="text-[10px] text-slate-400">{isOpen ? '▴' : '▾'}</span>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="p-2.5 space-y-1.5 bg-white dark:bg-[#18282E]">
                      {group.users.length === 0 ? (
                        <div className="text-[11px] text-slate-400 italic px-2 py-1">No staff in this group</div>
                      ) : (
                        group.users.map((su) => renderStaffRow(su, group.key))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-3.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2 max-w-md">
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
          {branches.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Assign to branches (leave unchecked for all):</span>
              {branches.map((b) => (
                <label key={b.id} className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newStaffBranchIds.includes(b.id)}
                    onChange={() => toggleNewStaffBranch(b.id)}
                    className="accent-teal-600"
                  />
                  <span>{b.name}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        {staffError && (
          <p className="text-[11px] text-rose-500 mt-1.5 font-medium">{staffError}</p>
        )}
      </div>

      {/* Presets Management Section (Editable + Reorderable) */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
          Configure Quick Presets
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {presets.map((p, i) => {
            const isEditing = editingPreset?.id === p.id;
            return (
              <div key={p.id} className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0E1E25] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2D3E44]">
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      value={editingPreset.label}
                      onChange={(e) => setEditingPreset((prev) => ({ ...prev, label: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSavePresetLabel();
                        if (e.key === 'Escape') setEditingPreset(null);
                      }}
                      className="flex-1 min-w-0 px-2 py-0.5 text-xs border border-teal-500 rounded bg-white dark:bg-[#18282E] focus:outline-none"
                      autoFocus
                    />
                    <button type="button" onClick={handleSavePresetLabel} className="text-xs font-bold text-teal-600 dark:text-[#00C7B7] cursor-pointer">✓</button>
                    <button type="button" onClick={() => setEditingPreset(null)} className="text-xs text-slate-400 cursor-pointer">✕</button>
                  </div>
                ) : (
                  <>
                    <span className="text-xs text-slate-800 dark:text-slate-200 truncate flex-1">{p.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => setEditingPreset({ id: p.id, label: p.label })} className="p-0.5 text-slate-400 hover:text-teal-500 cursor-pointer" title="Edit preset">✎</button>
                      <button type="button" onClick={() => handleMovePreset(p.id, 'up')} disabled={i === 0} className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer">▲</button>
                      <button type="button" onClick={() => handleMovePreset(p.id, 'down')} disabled={i === presets.length - 1} className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer">▼</button>
                      <button type="button" onClick={() => handleDeletePreset(p.id)} className="p-0.5 text-slate-400 hover:text-rose-500 cursor-pointer">✕</button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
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

      {/* Pending Claims Filters Management */}
      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
        <div className="mb-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Pending Claims Filters
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Rename existing claim filters or add new custom filters for the Claims dropdown.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {claimFilters.map((f) => {
            const isEditing = editingFilter?.key === f.key;
            const style = getFilterColorStyle(f.color);
            return (
              <div key={f.key} className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0E1E25] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2D3E44]">
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      value={editingFilter.label}
                      onChange={(e) => setEditingFilter((prev) => ({ ...prev, label: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveFilterLabel();
                        if (e.key === 'Escape') setEditingFilter(null);
                      }}
                      className="flex-1 min-w-0 px-2 py-0.5 text-xs border border-teal-500 rounded bg-white dark:bg-[#18282E] focus:outline-none"
                      autoFocus
                    />
                    <button type="button" onClick={handleSaveFilterLabel} disabled={savingFilter} className="text-xs font-bold text-teal-600 dark:text-[#00C7B7] cursor-pointer">✓</button>
                    <button type="button" onClick={() => setEditingFilter(null)} className="text-xs text-slate-400 cursor-pointer">✕</button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                      <span className="text-xs text-slate-800 dark:text-slate-200 truncate">{f.label}</span>
                      {f.builtin && (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-[#18282E] text-slate-500 dark:text-slate-400 shrink-0">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => setEditingFilter({ key: f.key, label: f.label })} className="p-0.5 text-slate-400 hover:text-teal-500 cursor-pointer" title="Rename filter">✎</button>
                      {!f.builtin && (
                        <button type="button" onClick={() => handleDeleteClaimFilter(f.key)} disabled={savingFilter} className="p-0.5 text-slate-400 hover:text-rose-500 cursor-pointer" title="Delete filter">✕</button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3 max-w-lg">
          <input
            type="text"
            value={newFilterLabel}
            onChange={(e) => setNewFilterLabel(e.target.value)}
            placeholder="Add new claim filter..."
            className="flex-1 min-w-44 border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            onKeyDown={(e) => { if (e.key === 'Enter') handleAddClaimFilter(); }}
          />
          <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25]">
            {FILTER_COLOR_OPTIONS.map((c) => {
              const s = getFilterColorStyle(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewFilterColor(c)}
                  title={c}
                  className={`w-3.5 h-3.5 rounded-full ${s.dot} transition cursor-pointer ${newFilterColor === c ? 'ring-2 ring-offset-1 ring-teal-500 dark:ring-offset-[#0E1E25] scale-110' : 'opacity-60 hover:opacity-100'}`}
                />
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleAddClaimFilter}
            disabled={!newFilterLabel.trim() || savingFilter}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-50 transition cursor-pointer"
          >
            Add Filter
          </button>
        </div>
      </div>

      {/* Audit Log */}
      <SearchFilterBar onSearch={setSearchText} onFilter={handleFilter} tabName="Audit Log">
        <ExportExcelButton onExport={handleExport} tabName="Audit Log" />
      </SearchFilterBar>

      <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setShowAuditEntries((prev) => !prev)}
          className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50/60 dark:hover:bg-[#22353D]/40 transition cursor-pointer"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            Audit Log Entries
          </h3>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-400">
              {loading ? 'Loading...' : `${filteredEntries.length} entries`}
            </span>
            <span className="text-[10px] text-slate-400">{showAuditEntries ? '▴' : '▾'}</span>
          </div>
        </button>

        {showAuditEntries && (
          <div className="border-t border-slate-200 dark:border-[#2D3E44]">
            {loading ? (
              <div className="text-center py-12 text-slate-400 text-xs">Loading audit entries...</div>
            ) : filteredEntries.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                No audit log entries found
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/50 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 w-44">Timestamp</th>
                      <th className="py-3 px-4 w-32">User</th>
                      <th className="py-3 px-3 w-20">Role</th>
                      <th className="py-3 px-4 w-36">Action</th>
                      <th className="py-3 px-4 w-28 font-mono">{urnLabel}</th>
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
            )}
          </div>
        )}
      </div>
    </div>
  );
}
