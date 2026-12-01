import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import NameAutocomplete from './NameAutocomplete';
import { useUrnLabel, useUrnLength } from '../hooks/useUrnLabel';
import { parseCancelledExcel } from '../utils/cancelledExcelParser';
import { playScanSound } from '../utils/scanAudio';
import { todayDateString } from '../utils/dateHelpers';

const QrCameraScanner = lazy(() => import('./QrCameraScanner'));

const DEFAULT_REASON_CHIPS = [
  'Customer not reachable',
  'Customer cancelled',
  'Wrong address',
  'Refused delivery',
  'Rescheduled',
];

function isValidAmount(val) {
  if (val === 0 || val === '0') return true;
  if (val === '' || val === null || val === undefined) return false;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0;
}

export default function CancelledBatchImportModal({
  isOpen,
  onClose,
  onSuccess,
  branchId = '',
  branches = [],
  isAllBranches = false,
  names = [],
  getNamesForBranch,
  existingActiveOrders = [],
}) {
  const urnLabel = useUrnLabel();
  const urnLength = useUrnLength();

  const [formBranchId, setFormBranchId] = useState('');
  const [staffName, setStaffName] = useState('');
  const [excelInfo, setExcelInfo] = useState(null);
  const [parsingExcel, setParsingExcel] = useState(false);
  const [excelError, setExcelError] = useState('');
  const [showMapping, setShowMapping] = useState(false);
  const [columnOverride, setColumnOverride] = useState({});

  const [cameraActive, setCameraActive] = useState(false);
  const [manualOrderId, setManualOrderId] = useState('');
  const [scanFeedback, setScanFeedback] = useState(null);
  const [flashState, setFlashState] = useState(null);

  const [stagedRows, setStagedRows] = useState([]);
  const [existingDbOrders, setExistingDbOrders] = useState(() => new Set(existingActiveOrders));
  const [conflictOrders, setConflictOrders] = useState(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [activeReasonRowId, setActiveReasonRowId] = useState(null);

  const fileInputRef = useRef(null);
  const selectedFileRef = useRef(null);
  const manualInputRef = useRef(null);
  const flashTimerRef = useRef(null);

  const resetAllState = useCallback(() => {
    setCameraActive(false);
    setExcelInfo(null);
    setExcelError('');
    setShowMapping(false);
    setColumnOverride({});
    setManualOrderId('');
    setScanFeedback(null);
    setFlashState(null);
    setStagedRows([]);
    setConflictOrders(new Set());
    setSubmitError('');
    setActiveReasonRowId(null);
    selectedFileRef.current = null;
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  // Load existing active + claimed order numbers once per modal open
  useEffect(() => {
    if (!isOpen) return;
    setFormBranchId(isAllBranches ? '' : branchId);
    const initialSet = new Set(existingActiveOrders.map((o) => String(o).trim()).filter(Boolean));
    setExistingDbOrders(initialSet);

    let cancelled = false;
    fetch('/api/cancelled-deliveries?existing_orders=true', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const merged = new Set(initialSet);
        (data.active_orders || []).forEach((o) => merged.add(String(o).trim()));
        (data.claimed_orders || []).forEach((o) => merged.add(String(o).trim()));
        setExistingDbOrders(merged);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, branchId, isAllBranches, existingActiveOrders]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const triggerFlash = useCallback((state) => {
    setFlashState(state);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashState(null), 900);
  }, []);

  const handleCloseAttempt = useCallback(() => {
    if (stagedRows.length > 0 && !confirm('You have unsaved scanned entries. Discard them and close?')) {
      return;
    }
    resetAllState();
    onClose();
  }, [stagedRows.length, resetAllState, onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handler = (e) => {
      if (e.key === 'Escape') handleCloseAttempt();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, handleCloseAttempt]);

  const handleExcelFile = async (file, override = null) => {
    if (!file) return;
    setParsingExcel(true);
    setExcelError('');
    try {
      const parsed = await parseCancelledExcel(file, override);
      selectedFileRef.current = file;
      setExcelInfo({ ...parsed, fileName: file.name });
      setColumnOverride(parsed.mapping);
      setScanFeedback({
        type: 'info',
        message: `Loaded ${parsed.rowCount} rows from "${parsed.sheetName}". Start camera scan or enter Order ID.`,
      });
      setTimeout(() => manualInputRef.current?.focus(), 100);
    } catch (err) {
      setExcelError(err.message || 'Failed to parse Excel file');
    } finally {
      setParsingExcel(false);
    }
  };

  const handleApplyMapping = async () => {
    if (!selectedFileRef.current) return;
    await handleExcelFile(selectedFileRef.current, columnOverride);
    setShowMapping(false);
  };

  const processOrderLookup = useCallback((rawCode) => {
    const orderId = String(rawCode || '').trim();
    if (!orderId) return;

    // 1. Duplicate in current batch
    if (stagedRows.some((r) => r.order_number === orderId)) {
      playScanSound('duplicate');
      triggerFlash('duplicate');
      setScanFeedback({
        type: 'duplicate',
        message: `Blocked: Order #${orderId} is already in the current batch.`,
      });
      return;
    }

    // 2. Already in DB (active or claimed)
    if (existingDbOrders.has(orderId)) {
      playScanSound('duplicate');
      triggerFlash('duplicate');
      setScanFeedback({
        type: 'duplicate',
        message: `Blocked: Order #${orderId} already exists in Cancelled/Claimed Deliveries.`,
      });
      return;
    }

    // 3. Lookup in Excel Map
    const match = excelInfo?.rowsMap?.get(orderId);
    if (!match) {
      playScanSound('not_found');
      triggerFlash('not_found');
      setScanFeedback({
        type: 'not_found',
        message: `Order #${orderId} was not found in the uploaded Excel sheet.`,
        missingOrderId: orderId,
      });
      return;
    }

    const localId = `${orderId}-${Date.now()}`;
    setStagedRows((prev) => [{ localId, ...match }, ...prev]);
    setActiveReasonRowId(localId);
    playScanSound('success');
    triggerFlash('success');
    setScanFeedback({
      type: 'success',
      message: `Added Order #${orderId} — ${match.patient_name || 'Customer'} (${urnLabel}: ${match.urn || '—'})`,
    });
  }, [stagedRows, existingDbOrders, excelInfo, urnLabel, triggerFlash]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualOrderId.trim()) return;
    processOrderLookup(manualOrderId);
    setManualOrderId('');
    manualInputRef.current?.focus();
  };

  const handleAddManualRow = (orderId) => {
    const cleaned = String(orderId || '').trim();
    if (!cleaned) return;
    if (stagedRows.some((r) => r.order_number === cleaned) || existingDbOrders.has(cleaned)) {
      setScanFeedback({ type: 'duplicate', message: `Order #${cleaned} already exists.` });
      return;
    }
    const localId = `${cleaned}-${Date.now()}`;
    setStagedRows((prev) => [
      {
        localId,
        order_number: cleaned,
        urn: '',
        patient_name: '',
        delivery_date: todayDateString(),
        total_amount: 0,
        cancellation_reason: '',
        isManual: true,
      },
      ...prev,
    ]);
    setActiveReasonRowId(localId);
    setScanFeedback({ type: 'info', message: `Added blank row for Order #${cleaned}. Fill in details below.` });
  };

  const updateRow = (localId, field, value) => {
    setStagedRows((prev) => prev.map((r) => (r.localId === localId ? { ...r, [field]: value } : r)));
  };

  const deleteRow = (localId) => {
    setStagedRows((prev) => prev.filter((r) => r.localId !== localId));
  };

  const reasonChips = useMemo(() => {
    const excelReasons = excelInfo?.uniqueReasons || [];
    const merged = [...excelReasons];
    DEFAULT_REASON_CHIPS.forEach((c) => {
      if (!merged.some((r) => r.toLowerCase() === c.toLowerCase())) merged.push(c);
    });
    return merged.slice(0, 10);
  }, [excelInfo]);

  const summary = useMemo(() => {
    let totalAmount = 0;
    let invalidCount = 0;
    let nonStdUrnCount = 0;
    stagedRows.forEach((r) => {
      if (isValidAmount(r.total_amount)) totalAmount += Number(r.total_amount);
      const urnStr = String(r.urn || '').trim();
      if (!urnStr || !r.delivery_date || !isValidAmount(r.total_amount) || !String(r.order_number || '').trim()) {
        invalidCount += 1;
      }
      if (urnStr && urnStr.length !== urnLength) {
        nonStdUrnCount += 1;
      }
    });
    return {
      count: stagedRows.length,
      totalAmount: Math.round(totalAmount * 100) / 100,
      invalidCount,
      nonStdUrnCount,
    };
  }, [stagedRows, urnLength]);

  const targetBranch = isAllBranches ? formBranchId : branchId;
  const eligibleNames = isAllBranches && formBranchId && getNamesForBranch
    ? getNamesForBranch(formBranchId)
    : names;

  const canSubmit =
    stagedRows.length > 0 &&
    Boolean(targetBranch) &&
    Boolean(staffName.trim()) &&
    summary.invalidCount === 0 &&
    !submitting;

  const handleSubmitBatch = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError('');
    setConflictOrders(new Set());

    try {
      const res = await fetch('/api/cancelled-deliveries?action=batch', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branch_id: targetBranch,
          created_by: staffName.trim(),
          entries: stagedRows.map((r) => ({
            urn: String(r.urn || '').trim(),
            patient_name: String(r.patient_name || '').trim(),
            delivery_date: r.delivery_date,
            total_amount: Number(r.total_amount),
            cancellation_reason: String(r.cancellation_reason || '').trim(),
            order_number: String(r.order_number || '').trim(),
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && Array.isArray(data.duplicates)) {
          setConflictOrders(new Set(data.duplicates));
        }
        throw new Error(data.error || 'Failed to register batch');
      }

      resetAllState();
      onSuccess?.();
      onClose();
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs" onClick={handleCloseAttempt} />
      <div className="relative bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-2xl w-full max-w-5xl my-4 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/60">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Batch Cancelled Deliveries — Excel & QR Scanner</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              1. Upload Excel &rarr; 2. Scan QR codes (continuous) or enter Order ID &rarr; 3. Review & Add Entries
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseAttempt}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Batch Context: Branch & Staff Name */}
          <div className="flex flex-wrap items-end gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1E25] border border-slate-200 dark:border-[#2D3E44]">
            {isAllBranches && (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Target Branch <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formBranchId}
                  onChange={(e) => setFormBranchId(e.target.value)}
                  className="border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="">Select branch...</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>{b.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Your Name (for whole batch) <span className="text-rose-500">*</span>
              </label>
              <NameAutocomplete
                value={staffName}
                onChange={setStaffName}
                names={eligibleNames}
                required
                className="!py-2 !text-xs w-48"
              />
            </div>

            {/* Step 1: Excel Upload */}
            <div className="flex-1 min-w-64">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Step 1: Upload Excel Sheet (.xlsx / .xls / .csv)
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => handleExcelFile(e.target.files?.[0])}
                  className="block text-xs text-slate-600 dark:text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#00C7B7]/15 file:text-teal-700 dark:file:text-[#00C7B7] hover:file:bg-[#00C7B7]/25 cursor-pointer"
                />
                {parsingExcel && <span className="text-xs text-teal-600">Parsing...</span>}
                {excelInfo && (
                  <button
                    type="button"
                    onClick={() => setShowMapping((p) => !p)}
                    className="text-[11px] font-medium text-slate-500 hover:text-teal-600 dark:text-slate-400 underline cursor-pointer"
                  >
                    {showMapping ? 'Hide Column Mapping' : 'Column Mapping'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {excelError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
              {excelError}
            </div>
          )}

          {/* Collapsible Column Mapping Override */}
          {showMapping && excelInfo && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1E25] border border-slate-200 dark:border-[#2D3E44] space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Excel Column Mapping ({excelInfo.fileName})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'order_number', label: 'Order ID' },
                  { key: 'urn', label: urnLabel },
                  { key: 'patient_name', label: 'Customer Name' },
                  { key: 'delivery_date', label: 'Date / Time' },
                  { key: 'total_amount', label: 'Total Amt' },
                  { key: 'cancellation_reason', label: 'Cancellation Reason' },
                  { key: 'notes', label: 'Notes' },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-[10px] text-slate-500 mb-0.5">{f.label}</label>
                    <select
                      value={columnOverride[f.key] || ''}
                      onChange={(e) => setColumnOverride((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="w-full text-xs rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#18282E] px-2 py-1"
                    >
                      <option value="">(None)</option>
                      {excelInfo.headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyMapping}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#00C7B7] text-slate-950 cursor-pointer"
                >
                  Re-index Excel
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Camera QR Scanner + Manual / USB Order ID */}
          {excelInfo && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-200 dark:border-[#2D3E44] bg-white dark:bg-[#18282E]">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Step 2: Front Camera QR Scanner (Continuous)
                  </span>
                  <button
                    type="button"
                    onClick={() => setCameraActive((p) => !p)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                      cameraActive
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                        : 'bg-[#00C7B7] text-slate-950 hover:bg-[#00b0a2]'
                    }`}
                  >
                    {cameraActive ? 'Pause Camera' : 'Start Camera Scan'}
                  </button>
                </div>

                {cameraActive ? (
                  <Suspense fallback={<div className="h-44 rounded-xl bg-slate-900 flex items-center justify-center text-xs text-slate-400">Loading scanner...</div>}>
                    <QrCameraScanner active={cameraActive} onScan={processOrderLookup} flashState={flashState} />
                  </Suspense>
                ) : (
                  <div className="h-36 rounded-xl border border-dashed border-slate-300 dark:border-[#2D3E44] bg-slate-50/50 dark:bg-[#0E1E25]/50 flex flex-col items-center justify-center text-center p-4 gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Click <strong>Start Camera Scan</strong> to scan QR codes rapidly with your front camera.
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Manual Order ID / USB Scanner Input
                  </label>
                  <form onSubmit={handleManualSubmit} className="flex gap-2">
                    <input
                      ref={manualInputRef}
                      type="text"
                      value={manualOrderId}
                      onChange={(e) => setManualOrderId(e.target.value)}
                      placeholder="Scan or type Order ID (e.g. 4565721) + Enter"
                      className="flex-1 border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                    <button
                      type="submit"
                      disabled={!manualOrderId.trim()}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-800 dark:bg-[#22353D] text-white hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Lookup
                    </button>
                  </form>
                </div>

                {scanFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs border flex items-center justify-between gap-2 ${
                      scanFeedback.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : scanFeedback.type === 'duplicate'
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                        : scanFeedback.type === 'not_found'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                        : 'bg-teal-500/10 border-teal-500/30 text-teal-700 dark:text-[#00C7B7]'
                    }`}
                  >
                    <span>{scanFeedback.message}</span>
                    {scanFeedback.missingOrderId && (
                      <button
                        type="button"
                        onClick={() => handleAddManualRow(scanFeedback.missingOrderId)}
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-white dark:bg-[#18282E] border border-current text-[11px] font-semibold cursor-pointer"
                      >
                        Add Manually
                      </button>
                    )}
                  </div>
                )}

                {/* Quick Cancellation Reason Chips */}
                {reasonChips.length > 0 && stagedRows.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Quick Reason Chips {activeReasonRowId ? '(applies to selected row)' : ''}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {reasonChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => {
                            const targetId = activeReasonRowId || stagedRows[0]?.localId;
                            if (targetId) updateRow(targetId, 'cancellation_reason', chip);
                          }}
                          className="px-2 py-0.5 rounded-md text-[10px] bg-slate-100 dark:bg-[#0E1E25] hover:bg-teal-500/15 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#2D3E44] transition cursor-pointer"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Live Batch Summary Strip */}
          {stagedRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0E1E25] border border-slate-200 dark:border-[#2D3E44] text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  Staged: <strong className="font-mono text-teal-600 dark:text-[#00C7B7]">{summary.count}</strong>
                </span>
                <span>
                  Total Amount Sum: <strong className="font-mono text-slate-900 dark:text-white">{summary.totalAmount.toFixed(2)}</strong>
                </span>
                {summary.nonStdUrnCount > 0 && (
                  <span className="text-amber-600 dark:text-amber-400 text-[11px]">
                    {summary.nonStdUrnCount} non-standard {urnLabel}(s) (allowed)
                  </span>
                )}
                {summary.invalidCount > 0 && (
                  <span className="text-rose-500 font-semibold text-[11px]">
                    {summary.invalidCount} row(s) missing required fields
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Staged Batch Editable Table (Exact Placement Order) */}
          {stagedRows.length > 0 && (
            <div className="border border-slate-200 dark:border-[#2D3E44] rounded-xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/60 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3">{urnLabel}</th>
                    <th className="py-2.5 px-3">Customer Name</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Total Amount</th>
                    <th className="py-2.5 px-3">Cancellation Reason</th>
                    <th className="py-2.5 px-3">Order ID</th>
                    <th className="py-2.5 px-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2D3E44]/40">
                  {stagedRows.map((r) => {
                    const isConflict = conflictOrders.has(r.order_number);
                    const urnStr = String(r.urn || '').trim();
                    const nonStd = urnStr && urnStr.length !== urnLength;
                    const amtValid = isValidAmount(r.total_amount);

                    return (
                      <tr
                        key={r.localId}
                        onClick={() => setActiveReasonRowId(r.localId)}
                        className={`${isConflict ? 'bg-rose-500/10' : ''} hover:bg-slate-50/50 dark:hover:bg-[#22353D]/30`}
                      >
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={r.urn}
                              onChange={(e) => updateRow(r.localId, 'urn', e.target.value)}
                              placeholder={urnLabel}
                              className={`w-24 font-mono rounded border px-2 py-1 text-xs bg-white dark:bg-[#0E1E25] ${
                                !urnStr ? 'border-rose-400' : 'border-slate-300 dark:border-[#2D3E44]'
                              }`}
                            />
                            {nonStd && (
                              <span title={`Differs from ${urnLength} chars`} className="text-[9px] px-1 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                non-std
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={r.patient_name}
                            onChange={(e) => updateRow(r.localId, 'patient_name', e.target.value)}
                            placeholder="Customer name"
                            className="w-36 rounded border border-slate-300 dark:border-[#2D3E44] px-2 py-1 text-xs bg-white dark:bg-[#0E1E25]"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="date"
                            value={r.delivery_date}
                            onChange={(e) => updateRow(r.localId, 'delivery_date', e.target.value)}
                            className={`w-32 rounded border px-2 py-1 text-xs bg-white dark:bg-[#0E1E25] ${
                              !r.delivery_date ? 'border-rose-400' : 'border-slate-300 dark:border-[#2D3E44]'
                            }`}
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={r.total_amount}
                            onChange={(e) => updateRow(r.localId, 'total_amount', e.target.value)}
                            className={`w-24 font-mono rounded border px-2 py-1 text-xs bg-white dark:bg-[#0E1E25] ${
                              !amtValid ? 'border-rose-400' : 'border-slate-300 dark:border-[#2D3E44]'
                            }`}
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={r.cancellation_reason}
                            onChange={(e) => updateRow(r.localId, 'cancellation_reason', e.target.value)}
                            placeholder="Reason..."
                            className="w-44 rounded border border-slate-300 dark:border-[#2D3E44] px-2 py-1 text-xs bg-white dark:bg-[#0E1E25]"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={r.order_number}
                            onChange={(e) => updateRow(r.localId, 'order_number', e.target.value)}
                            className={`w-28 font-mono rounded border px-2 py-1 text-xs bg-white dark:bg-[#0E1E25] ${
                              !String(r.order_number || '').trim() || isConflict
                                ? 'border-rose-400'
                                : 'border-slate-300 dark:border-[#2D3E44]'
                            }`}
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => deleteRow(r.localId)}
                            className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                            title="Remove from batch"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {submitError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
              {submitError}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-[#2D3E44] bg-slate-50/75 dark:bg-[#0E1E25]/60">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Excel data stays in browser memory only and is cleared automatically after adding entries.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCloseAttempt}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#2D3E44] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#22353D] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmitBatch}
              disabled={!canSubmit}
              className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#00C7B7] hover:bg-[#00b0a2] text-slate-950 disabled:opacity-40 transition cursor-pointer"
            >
              {submitting ? 'Adding Entries...' : `Add Entries (${stagedRows.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
