import { useState, useCallback, useEffect, useMemo, lazy, Suspense } from 'react';
import { useAuth } from './hooks/useAuth';
import { useDashboard } from './hooks/useDashboard';
import { useNames } from './hooks/useNames';
import { useBranches } from './hooks/useBranches';
import { useDarkMode } from './hooks/useDarkMode';
import { UrnLabelContext } from './hooks/useUrnLabel';
import { EmojiSettingsContext } from './components/EmojiPickerButton';
import LoginPage from './components/LoginPage';
import Dashboard from './components/Dashboard';
import GlobalURNSearch from './components/GlobalURNSearch';
import TabPending from './components/TabPending';
import TaskTrackerLogo from './components/TaskTrackerLogo';
import { mergeClaimFilters } from './utils/claimFilters';

const SuperAdminPortal = lazy(() => import('./components/SuperAdminPortal'));
const TabResolved = lazy(() => import('./components/TabResolved'));
const TabNotActioned = lazy(() => import('./components/TabNotActioned'));
const TabTransactions = lazy(() => import('./components/TabTransactions'));
const TabAdminAuditLog = lazy(() => import('./components/TabAdminAuditLog'));
const TabAdminAnalytics = lazy(() => import('./components/TabAdminAnalytics'));
const TabPendingStocks = lazy(() => import('./components/TabPendingStocks'));
const TabCancelledDeliveries = lazy(() => import('./components/TabCancelledDeliveries'));
const TabEarlyRefills = lazy(() => import('./components/TabEarlyRefills'));
const TabBranchMedications = lazy(() => import('./components/TabBranchMedications'));
const URNHistoryModal = lazy(() => import('./components/URNHistoryModal'));

export const DEFAULT_TABS = [
  { key: 'pending', label: 'Pending Claims' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'not-actioned', label: 'Action Needed' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'pending-stocks', label: 'Pending Stocks' },
  { key: 'cancelled-deliveries', label: 'Cancelled Deliveries' },
  { key: 'early-refills', label: 'Early Refills' },
  { key: 'branch-medications', label: 'Branch Transfers' },
];

export function mergeTabConfig(tabConfig = [], hiddenTabs = []) {
  const defaultMap = Object.fromEntries(DEFAULT_TABS.map((t) => [t.key, t]));
  const result = [];
  const seen = new Set();

  (Array.isArray(tabConfig) ? tabConfig : []).forEach((item) => {
    if (defaultMap[item.key] && !seen.has(item.key)) {
      seen.add(item.key);
      result.push({
        key: item.key,
        label: item.label || defaultMap[item.key].label,
        hidden: typeof item.hidden === 'boolean' ? item.hidden : hiddenTabs.includes(item.key),
      });
    }
  });

  DEFAULT_TABS.forEach((t) => {
    if (!seen.has(t.key)) {
      result.push({ key: t.key, label: t.label, hidden: hiddenTabs.includes(t.key) });
    }
  });

  return result;
}

export default function App() {
  const {
    role,
    chainCode,
    urnLabel,
    urnLength,
    hiddenTabs,
    tabConfig,
    claimFilters,
    initialBranches,
    initialStaffUsers,
    initialDashboard,
    isAdmin,
    isSuperAdmin,
    isAuthenticated,
    loading: authLoading,
    login,
    logout,
    updateTabConfig,
    updateClaimFilters,
    toggleCommentEmojis,
  } = useAuth();

  const { branches, activeBranchId, setActiveBranchId, addBranch, renameBranch, deleteBranch } = useBranches(isAdmin, initialBranches);
  const dashboard = useDashboard(activeBranchId, initialDashboard);
  const { names, staffUsers, refreshNames, getNamesForBranch, addName, updateNameBranches, deleteName } = useNames(initialStaffUsers);
  const { isDark, toggle: toggleTheme } = useDarkMode();

  const [activeTab, setActiveTab] = useState('pending');
  const [historyUrn, setHistoryUrn] = useState(null);
  const [tabSearchSeed, setTabSearchSeed] = useState(null);

  const mergedTabs = mergeTabConfig(tabConfig, hiddenTabs);
  const mergedClaimFilters = useMemo(() => mergeClaimFilters(claimFilters), [claimFilters]);
  const effectiveHidden = mergedTabs.filter((t) => t.hidden).map((t) => t.key);
  const visibleOperationalTabs = mergedTabs.filter((t) => !t.hidden);

  useEffect(() => {
    if (effectiveHidden.includes(activeTab) && visibleOperationalTabs.length > 0) {
      setActiveTab(visibleOperationalTabs[0].key);
    }
  }, [effectiveHidden, activeTab, visibleOperationalTabs]);

  useEffect(() => {
    if (isAuthenticated && !isSuperAdmin && activeBranchId) {
      dashboard.refresh(activeBranchId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isSuperAdmin, activeBranchId]);

  const handleDataChange = useCallback(() => {
    dashboard.refresh(activeBranchId, true);
  }, [dashboard, activeBranchId]);

  const handleOpenHistory = useCallback((urn) => {
    setHistoryUrn(urn);
  }, []);

  const handleGlobalSearchResult = useCallback((result) => {
    if (!effectiveHidden.includes(result.tab)) {
      setActiveTab(result.tab);
      const targetQuery = result.urn || result.order_number || '';
      if (targetQuery) {
        setTabSearchSeed({
          tab: result.tab,
          query: targetQuery,
          isArchive: Boolean(result.is_archive),
          key: Date.now(),
        });
      } else {
        setTabSearchSeed(null);
      }
    }
  }, [effectiveHidden]);

  const handleManualTabChange = useCallback((nextTab) => {
    setTabSearchSeed(null);
    setActiveTab(nextTab);
  }, []);

  const urnConfig = useMemo(() => ({ label: urnLabel, length: urnLength }), [urnLabel, urnLength]);
  const showCommentEmojis = !hiddenTabs.includes('__hide_emojis__');

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0E1E25]">
        <div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage onLogin={login} />;
  }

  if (isSuperAdmin) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0E1E25]"><div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" /></div>}>
        <SuperAdminPortal onLogout={logout} />
      </Suspense>
    );
  }

  const isAllBranches = isAdmin && activeBranchId === 'all';
  const eligibleNames = getNamesForBranch(activeBranchId);

  const allTabs = [...visibleOperationalTabs];
  if (isAdmin) {
    allTabs.push({ key: 'analytics', label: 'Analytics' });
    allTabs.push({ key: 'audit-log', label: 'Audit Log' });
  }

  return (
    <UrnLabelContext.Provider value={urnConfig}>
    <EmojiSettingsContext.Provider value={showCommentEmojis}>
    <div className="min-h-screen bg-slate-50 dark:bg-[#0E1E25] text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* Top Header */}
      <header className="border-b border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <TaskTrackerLogo className="w-6 h-6 shrink-0" />
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
              Pharmacy Tracker
            </span>
            {chainCode && (
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-teal-500/10 text-teal-600 dark:text-[#00C7B7] border border-teal-500/20">
                {chainCode}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Branch Switcher */}
            {branches.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="hidden md:inline text-[11px] font-medium text-slate-400">Branch:</span>
                <select
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
                >
                  {isAdmin && <option value="all">All Branches</option>}
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Dark mode switch */}
            <button
              onClick={toggleTheme}
              type="button"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-600 dark:text-slate-300 hover:border-teal-500/50 transition cursor-pointer"
              title="Toggle color mode"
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

            {/* Role indicator */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#0E1E25] border border-slate-200 dark:border-[#2D3E44]">
              <span className={`w-1.5 h-1.5 rounded-full ${isAdmin ? 'bg-amber-400' : 'bg-teal-400'}`} />
              <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-300 capitalize">
                {role}
              </span>
            </div>

            <button
              onClick={logout}
              className="text-xs text-slate-500 hover:text-rose-500 dark:hover:text-rose-400 px-2 py-1 transition cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Global URN & User Search */}
        <GlobalURNSearch onSelectResult={handleGlobalSearchResult} names={names} branchId={activeBranchId} />

        {/* Dashboard Counters */}
        <Dashboard stats={dashboard} onTabChange={handleManualTabChange} hiddenTabs={effectiveHidden} tabs={mergedTabs} />

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-[#2D3E44] overflow-x-auto">
          {allTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => handleManualTabChange(tab.key)}
                className={`relative px-4 py-3 text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-2 ${
                  isActive
                    ? 'text-teal-600 dark:text-[#00C7B7]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {tab.key === 'not-actioned' && dashboard.not_actioned_count > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                    {dashboard.not_actioned_count}
                  </span>
                )}
                {tab.key === 'pending-stocks' && dashboard.pending_stocks_available_count > 0 && (
                  <span className="text-[11px] font-mono font-bold text-teal-600 dark:text-[#00C7B7]">
                    ({dashboard.pending_stocks_available_count})
                  </span>
                )}
                {tab.key === 'early-refills' && dashboard.early_refills_due_count > 0 && (
                  <span className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">
                    ({dashboard.early_refills_due_count})
                  </span>
                )}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#00C7B7]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="pb-12">
          <Suspense fallback={<div className="text-center py-12 text-slate-400 text-xs">Loading tab...</div>}>
            {activeTab === 'pending' && activeBranchId && (
              <TabPending
                role={role}
                names={eligibleNames}
                allNames={names}
                branchId={activeBranchId}
                branches={branches}
                isAllBranches={isAllBranches}
                getNamesForBranch={getNamesForBranch}
                claimFilters={mergedClaimFilters}
                initialSearch={tabSearchSeed?.tab === 'pending' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'resolved' && activeBranchId && (
              <TabResolved
                role={role}
                names={eligibleNames}
                branchId={activeBranchId}
                isAllBranches={isAllBranches}
                claimFilters={mergedClaimFilters}
                initialSearch={tabSearchSeed?.tab === 'resolved' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'not-actioned' && activeBranchId && (
              <TabNotActioned
                role={role}
                names={eligibleNames}
                branchId={activeBranchId}
                isAllBranches={isAllBranches}
                claimFilters={mergedClaimFilters}
                initialSearch={tabSearchSeed?.tab === 'not-actioned' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'transactions' && activeBranchId && (
              <TabTransactions
                role={role}
                names={eligibleNames}
                branchId={activeBranchId}
                branches={branches}
                isAllBranches={isAllBranches}
                getNamesForBranch={getNamesForBranch}
                initialSearch={tabSearchSeed?.tab === 'transactions' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'pending-stocks' && activeBranchId && (
              <TabPendingStocks
                role={role}
                names={eligibleNames}
                branchId={activeBranchId}
                branches={branches}
                isAllBranches={isAllBranches}
                getNamesForBranch={getNamesForBranch}
                initialSearch={tabSearchSeed?.tab === 'pending-stocks' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'cancelled-deliveries' && activeBranchId && (
              <TabCancelledDeliveries
                role={role}
                names={eligibleNames}
                branchId={activeBranchId}
                branches={branches}
                isAllBranches={isAllBranches}
                getNamesForBranch={getNamesForBranch}
                initialSearch={tabSearchSeed?.tab === 'cancelled-deliveries' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'early-refills' && activeBranchId && (
              <TabEarlyRefills
                role={role}
                names={eligibleNames}
                branchId={activeBranchId}
                branches={branches}
                isAllBranches={isAllBranches}
                getNamesForBranch={getNamesForBranch}
                initialSearch={tabSearchSeed?.tab === 'early-refills' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'branch-medications' && activeBranchId && (
              <TabBranchMedications
                role={role}
                names={eligibleNames}
                branchId={activeBranchId}
                branches={branches}
                isAllBranches={isAllBranches}
                getNamesForBranch={getNamesForBranch}
                initialSearch={tabSearchSeed?.tab === 'branch-medications' ? tabSearchSeed : null}
                onOpenHistory={handleOpenHistory}
                onDataChange={handleDataChange}
              />
            )}
            {activeTab === 'analytics' && isAdmin && (
              <TabAdminAnalytics names={names} branchId={activeBranchId} />
            )}
            {activeTab === 'audit-log' && isAdmin && (
              <TabAdminAuditLog
                onOpenHistory={handleOpenHistory}
                names={names}
                staffUsers={staffUsers}
                branches={branches}
                branchId={activeBranchId}
                tabConfig={mergedTabs}
                onUpdateTabConfig={updateTabConfig}
                claimFilters={mergedClaimFilters}
                onUpdateClaimFilters={updateClaimFilters}
                showCommentEmojis={showCommentEmojis}
                onToggleCommentEmojis={toggleCommentEmojis}
                onRefreshNames={refreshNames}
                onAddName={addName}
                onUpdateNameBranches={updateNameBranches}
                onDeleteName={deleteName}
                onAddBranch={addBranch}
                onRenameBranch={renameBranch}
                onDeleteBranch={deleteBranch}
              />
            )}
          </Suspense>
        </div>
      </main>

      <Suspense fallback={null}>
        {historyUrn && (
          <URNHistoryModal
            isOpen={!!historyUrn}
            onClose={() => setHistoryUrn(null)}
            urn={historyUrn}
          />
        )}
      </Suspense>
    </div>
    </EmojiSettingsContext.Provider>
    </UrnLabelContext.Provider>
  );
}
