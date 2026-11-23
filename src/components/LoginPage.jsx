import { useState } from 'react';
import { useDarkMode } from '../hooks/useDarkMode';
import TaskTrackerLogo from './TaskTrackerLogo';

export default function LoginPage({ onLogin }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { isDark, toggle } = useDarkMode();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    setError('');
    try {
      await onLogin(password);
    } catch (err) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 dark:bg-[#0E1E25] text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* Top right theme toggle */}
      <div className="w-full max-w-7xl mx-auto px-6 py-4 flex justify-end">
        <button
          onClick={toggle}
          type="button"
          aria-label="Toggle theme"
          className="p-2 rounded-lg border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] text-slate-600 dark:text-slate-300 hover:border-teal-500/50 transition cursor-pointer shadow-xs"
        >
          {isDark ? (
            <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          ) : (
            <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          )}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          {/* Brand header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center mb-3">
              <TaskTrackerLogo className="w-12 h-12" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Pharmacy Tracker
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Internal Verification & Pending Authorization Tracker
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-8 shadow-xs">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  Access Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition text-sm"
                  autoFocus
                />
              </div>

              {error && (
                <div className="p-3 text-xs rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={!password || loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#00C7B7] hover:bg-[#00b0a2] active:bg-[#009b8e] text-slate-950 font-semibold text-sm transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-6 font-mono">
            Protected Pharmacy System &bull; Unauthorized access prohibited
          </p>
        </div>
      </div>
      <div />
    </div>
  );
}
