import { useUrnLabel } from '../hooks/useUrnLabel';

export default function DuplicateURNWarning({ isOpen, onClose, onConfirm, existingClaim }) {
  const urnLabel = useUrnLabel();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Existing {urnLabel} Notice</h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {urnLabel} <span className="font-mono font-bold text-teal-600 dark:text-[#00C7B7]">{existingClaim?.urn}</span> already has an active pending claim
          {existingClaim?.created_by && (
            <span> (logged on {existingClaim.entry_date} by <strong>{existingClaim.created_by}</strong>)</span>
          )}.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Would you like to register a separate new claim under this {urnLabel}?
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#0E1E25] hover:bg-slate-200 dark:hover:bg-[#22353D] rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-lg transition cursor-pointer"
          >
            Proceed Anyway
          </button>
        </div>
      </div>
    </div>
  );
}
