import { useState, useEffect, useCallback } from 'react';
import TaskTrackerLogo from './TaskTrackerLogo';
import { useDarkMode } from '../hooks/useDarkMode';
import { formatDate } from '../utils/dateHelpers';

export default function SuperAdminPortal({ onLogout }) {
  const { isDark, toggle: toggleTheme } = useDarkMode();
  const [chains, setChains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // New chain form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('Main Branch');
  const [urnLabel, setUrnLabel] = useState('URN');
  const [urnLength, setUrnLength] = useState('7');
  const [adminPassword, setAdminPassword] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchChains = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/chains', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load chains');
      setChains(await res.json());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChains();
  }, [fetchChains]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!code.trim() || !name.trim() || !adminPassword || !userPassword) return;
    setCreating(true);
    setError('');
    try {
      const res = await fetch('/api/chains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          default_branch: defaultBranch.trim() || 'Main Branch',
          urn_label: urnLabel,
          urn_length: parseInt(urnLength, 10) || 7,
          admin_password: adminPassword,
          user_password: userPassword,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create chain');
      }
      setCode('');
      setName('');
      setDefaultBranch('Main Branch');
      setUrnLabel('URN');
      setUrnLength('7');
      setAdminPassword('');
      setUserPassword('');
      await fetchChains();
    } catch (e) {
      setError(e.message);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (chain) => {
    await fetch(`/api/chains?id=${chain.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ active: !chain.active }),
    });
    await fetchChains();
  };

  const handleUrnLabelChange = async (chain, nextLabel) => {
    await fetch(`/api/chains?id=${chain.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ urn_label: nextLabel }),
    });
    await fetchChains();
  };

  const handleUrnLengthChange = async (chain, nextLength) => {
    const parsed = Math.max(1, Math.min(20, parseInt(nextLength, 10) || 7));
    if (parsed === (chain.urn_length || 7)) return;
    await fetch(`/api/chains?id=${chain.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ urn_length: parsed }),
    });
    await fetchChains();
  };

  const handleDelete = async (chain) => {
    if (!confirm(`Delete chain "${chain.name}" (${chain.code}) and ALL its branches and data? This cannot be undone.`)) return;
    await fetch(`/api/chains?id=${chain.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    await fetchChains();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0E1E25] text-slate-800 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TaskTrackerLogo className="w-6 h-6 shrink-0" />
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              Pharmacy Tracker — Super Admin
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              type="button"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {isDark ? '☀️' : '🌙'}
            </button>
            <button
              onClick={onLogout}
              className="text-xs text-slate-500 hover:text-rose-500 px-2 py-1 cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Create Chain Form */}
        <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-5 shadow-xs">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3.5">
            Create New Pharmacy Chain Portal
          </h2>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Chain Code</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. ALPHA"
                className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] rounded-lg px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Chain Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alpha Pharmacies"
                className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Initial Branch</label>
              <input
                type="text"
                value={defaultBranch}
                onChange={(e) => setDefaultBranch(e.target.value)}
                placeholder="Main Branch"
                className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">ID Label</label>
              <select
                value={urnLabel}
                onChange={(e) => setUrnLabel(e.target.value)}
                className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
              >
                <option value="URN">URN</option>
                <option value="MRN">MRN</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Allowed Digits</label>
              <input
                type="number"
                min="1"
                max="20"
                value={urnLength}
                onChange={(e) => setUrnLength(e.target.value)}
                placeholder="7"
                className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Admin Password</label>
              <input
                type="text"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Admin pass"
                className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">User Password</label>
              <input
                type="text"
                value={userPassword}
                onChange={(e) => setUserPassword(e.target.value)}
                placeholder="Staff pass"
                className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <button
              type="submit"
              disabled={!code.trim() || !name.trim() || !adminPassword || !userPassword || creating}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-40 transition cursor-pointer"
            >
              {creating ? 'Creating...' : 'Create Chain'}
            </button>
          </form>
          {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}
        </div>

        {/* Chains List */}
        <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#2D3E44] flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Registered Pharmacy Chains ({chains.length})
            </h3>
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading chains...</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
              {chains.map((c) => (
                <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-teal-500/10 text-teal-600 dark:text-[#00C7B7] border border-teal-500/20">
                        {c.code}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</span>
                      {!c.active && (
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-rose-500/10 text-rose-500">Disabled</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Branches ({c.branches?.length || 0}): {(c.branches || []).map((b) => b.name).join(', ') || 'None'} · Created {formatDate(c.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-400">Digits:</span>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        defaultValue={c.urn_length || 7}
                        onBlur={(e) => handleUrnLengthChange(c, e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                        className="w-14 text-xs font-mono px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-center"
                        title="Allowed number of digits for URN/MRN"
                      />
                    </div>
                    <select
                      value={c.urn_label || 'URN'}
                      onChange={(e) => handleUrnLabelChange(c, e.target.value)}
                      className="text-xs font-mono px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] cursor-pointer"
                      title="ID Label (URN or MRN)"
                    >
                      <option value="URN">URN</option>
                      <option value="MRN">MRN</option>
                    </select>
                    <button
                      onClick={() => handleToggleActive(c)}
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2D3E44] hover:bg-slate-50 dark:hover:bg-[#22353D] cursor-pointer"
                    >
                      {c.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      onClick={() => handleDelete(c)}
                      className="text-xs px-3 py-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
