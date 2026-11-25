import { useState, useCallback, useEffect } from 'react';
import { useAuth } from './hooks/useAuth';
import { useDashboard } from './hooks/useDashboard';
import { useNames } from './hooks/useNames';
import { useDarkMode } from './hooks/useDarkMode';
import LoginPage from './components/LoginPage';
import Dashboard from './components/Dashboard';
import GlobalURNSearch from './components/GlobalURNSearch';
import TabPending from './components/TabPending';
import TabResolved from './components/TabResolved';
import TabNotActioned from './components/TabNotActioned';
import TabTransactions from './components/TabTransactions';
import TabAdminAuditLog from './components/TabAdminAuditLog';
import TabAdminAnalytics from './components/TabAdminAnalytics';
import TabPendingStocks from './components/TabPendingStocks';
import TabCancelledDeliveries from './components/TabCancelledDeliveries';
import TabEarlyRefills from './components/TabEarlyRefills';
import TabBranchMedications from './components/TabBranchMedications';
import URNHistoryModal from './components/URNHistoryModal';
import AttachmentPanel from './components/AttachmentPanel';

import TaskTrackerLogo from './components/TaskTrackerLogo';

const TABS = [
  { key: 'pending', label: 'Pending Claims' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'not-actioned', label: 'Action Needed' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'pending-stocks', label: 'Pending Stocks' },
  { key: 'cancelled-deliveries', label: 'Cancelled Deliveries' },
  { key: 'early-refills', label: 'Early Refills' },
  { key: 'branch-medications', label: 'Branch Transfers' },
];

export default function App() {
  const { role, isAdmin, isAuthenticated, loading: authLoading, login, logout } = useAuth();
  const dashboard = useDashboard();
  const { names, refreshNames } = useNames();
  const { isDark, toggle: toggleTheme } = useDarkMode();

  const [activeTab, setActiveTab] = useState('pending');

  // Fire dashboard & names refresh immediately when auth cookie is confirmed set
  useEffect(() => {
    if (isAuthenticated) {
      dashboard.refresh();
      refreshNames();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // History modal state
  const [historyUrn, setHistoryUrn] = useState(null);

  // Attachment panel state
  const [attachmentState, setAttachmentState] = useState({ open: false, claimId: null, urn: null });

  const handleDataChange = useCallback(() => {
    dashboard.refresh();
    refreshNames();
  }, [dashboard, refreshNames]);

  const handleOpenHistory = useCallback((urn) => {
    setHistoryUrn(urn);
  }, []);

  const handleOpenAttachments = useCallback((claimId, urn) => {
    setAttachmentState({ open: true, claimId, urn });
  }, []);

  const handleGlobalSearchResult = useCallback((result) => {
    setActiveTab(result.tab);
  }, []);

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

  const allTabs = [...TABS];
  if (isAdmin) {
    allTabs.push({ key: 'analytics', label: 'Analytics' });
    allTabs.push({ key: 'audit-log', label: 'Audit Log' });
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0E1E25] text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* Top Header */}
      <header className="border-b border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TaskTrackerLogo className="w-6 h-6 shrink-0" />
            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                Pharmacy Tracker
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
        {/* Global URN Search */}
        <GlobalURNSearch onSelectResult={handleGlobalSearchResult} names={names} />

        {/* Dashboard Counters */}
        <Dashboard stats={dashboard} onTabChange={setActiveTab} />

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-[#2D3E44] overflow-x-auto">
          {allTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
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
          {activeTab === 'pending' && (
            <TabPending
              role={role}
              names={names}
              onOpenHistory={handleOpenHistory}
              onOpenAttachments={handleOpenAttachments}
              onDataChange={handleDataChange}
            />
          )}
          {activeTab === 'resolved' && (
            <TabResolved
              role={role}
              names={names}
              onOpenHistory={handleOpenHistory}
              onOpenAttachments={handleOpenAttachments}
              onDataChange={handleDataChange}
            />
          )}
          {activeTab === 'not-actioned' && (
            <TabNotActioned
              role={role}
              names={names}
              onOpenHistory={handleOpenHistory}
              onOpenAttachments={handleOpenAttachments}
              onDataChange={handleDataChange}
            />
          )}
          {activeTab === 'transactions' && (
            <TabTransactions
              role={role}
              names={names}
              onOpenHistory={handleOpenHistory}
              onDataChange={handleDataChange}
            />
          )}
          {activeTab === 'analytics' && isAdmin && (
            <TabAdminAnalytics names={names} />
          )}
          {activeTab === 'audit-log' && isAdmin && (
            <TabAdminAuditLog
              onOpenHistory={handleOpenHistory}
              names={names}
              onRefreshNames={refreshNames}
            />
          )}
          {activeTab === 'pending-stocks' && (
            <TabPendingStocks role={role} names={names} onDataChange={handleDataChange} />
          )}
          {activeTab === 'cancelled-deliveries' && (
            <TabCancelledDeliveries role={role} names={names} onDataChange={handleDataChange} />
          )}
          {activeTab === 'early-refills' && (
            <TabEarlyRefills role={role} names={names} onDataChange={handleDataChange} />
          )}
          {activeTab === 'branch-medications' && (
            <TabBranchMedications role={role} names={names} onDataChange={handleDataChange} />
          )}
        </div>
      </main>

      {/* URN History Modal */}
      <URNHistoryModal
        isOpen={!!historyUrn}
        onClose={() => setHistoryUrn(null)}
        urn={historyUrn}
      />

      {/* Attachment Panel */}
      <AttachmentPanel
        isOpen={attachmentState.open}
        onClose={() => setAttachmentState({ open: false, claimId: null, urn: null })}
        claimId={attachmentState.claimId}
        urn={attachmentState.urn}
        role={role}
        names={names}
      />
    </div>
  );
}
