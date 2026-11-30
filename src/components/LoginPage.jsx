import { useState } from 'react';
import { useDarkMode } from '../hooks/useDarkMode';
import TaskTrackerLogo from './TaskTrackerLogo';

export default function LoginPage({ onLogin }) {
  const [superAdminMode, setSuperAdminMode] = useState(false);
  const [chainCode, setChainCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { isDark, toggle } = useDarkMode();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;
    if (!superAdminMode && !chainCode.trim()) {
      setError('Please enter your Chain Code');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await onLogin({
        chainCode: chainCode.trim().toUpperCase(),
        password,
        superAdmin: superAdminMode,
      });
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
              {superAdminMode
                ? 'Super Admin — Chain Portal Management'
                : 'Internal Verification & Pending Authorization Tracker'}
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl p-8 shadow-xs">
            <form onSubmit={handleSubmit} className="space-y-4">
              {!superAdminMode && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    Chain Code / Portal ID
                  </label>
                  <input
                    type="text"
                    value={chainCode}
                    onChange={(e) => setChainCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MCME"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition text-sm font-mono uppercase"
                    autoFocus
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  {superAdminMode ? 'Super Admin Password' : 'Access Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition text-sm"
                    autoFocus={superAdminMode}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 text-xs rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={!password || (!superAdminMode && !chainCode.trim()) || loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#00C7B7] hover:bg-[#00b0a2] active:bg-[#009b8e] text-slate-950 font-semibold text-sm transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? 'Authenticating...' : superAdminMode ? 'Sign In as Super Admin' : 'Sign In'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-[#2D3E44] flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setSuperAdminMode((m) => !m);
                  setPassword('');
                  setError('');
                }}
                className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-[#00C7B7] transition cursor-pointer"
              >
                {superAdminMode ? '← Back to Chain Portal Login' : 'Super Admin Login →'}
              </button>
            </div>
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
