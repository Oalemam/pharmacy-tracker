import { useUrnLabel } from '../hooks/useUrnLabel';

export default function DuplicateURNWarning({
  isOpen,
  onClose,
  onConfirm,
  onAppendExisting,
  existingClaim,
  newStatusText = '',
  newUserName = '',
  contextLabel = 'Pending Claims',
  entryNoun = 'Claim',
  existingDetailLabel = 'Latest Status',
  appendLabel = 'Update to append',
}) {
  const urnLabel = useUrnLabel();
  if (!isOpen) return null;

  const existingDate = existingClaim?.entry_date || (existingClaim?.created_at ? existingClaim.created_at.split('T')[0] : '');
  const existingDetail = existingClaim?.status_latest || existingClaim?.medication || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Active {urnLabel} Found</h3>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1E25] border border-slate-200 dark:border-[#2D3E44] space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono font-bold text-teal-600 dark:text-[#00C7B7]">
              {urnLabel}: {existingClaim?.urn}
            </span>
            {existingClaim?.branch_name && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-[#22353D] text-slate-700 dark:text-slate-300">
                {existingClaim.branch_name}
              </span>
            )}
          </div>
          {existingClaim?.patient_name && (
            <div className="text-slate-600 dark:text-slate-300">
              Patient: <strong className="text-slate-900 dark:text-white">{existingClaim.patient_name}</strong>
            </div>
          )}
          <div className="text-slate-500 dark:text-slate-400 text-[11px]">
            Created by {existingClaim?.created_by || 'Unknown'}{existingDate ? ` on ${existingDate}` : ''}
          </div>
          {existingDetail && (
            <div className="pt-1 text-[11px] text-slate-600 dark:text-slate-300 italic">
              {existingDetailLabel}: &ldquo;{existingDetail}&rdquo;
            </div>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          This {urnLabel} is already active in {contextLabel}. Would you like to append your entry to the existing record or create a separate new {entryNoun.toLowerCase()}?
        </p>

        {newStatusText && (
          <div className="p-2.5 rounded-lg bg-teal-500/10 border border-teal-500/20 text-xs text-teal-700 dark:text-[#00C7B7]">
            <span className="font-semibold">{appendLabel}:</span> &ldquo;{newStatusText}&rdquo; {newUserName && `(by ${newUserName})`}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            type="button"
            className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#0E1E25] hover:bg-slate-200 dark:hover:bg-[#22353D] rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            type="button"
            className="px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition cursor-pointer"
          >
            Create Separate {entryNoun}
          </button>
          {onAppendExisting && (
            <button
              onClick={onAppendExisting}
              type="button"
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg shadow-sm transition cursor-pointer"
            >
              Append to Existing Entry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
