import { useState } from 'react';
import NameAutocomplete from './NameAutocomplete';
import QuickStatusPresets from './QuickStatusPresets';
import EmojiPickerButton from './EmojiPickerButton';
import { formatDateTime } from '../utils/dateHelpers';

export default function StatusLogCell({ claimId, statusEntries = [], onAddStatus, names = [] }) {
  const [expanded, setExpanded] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [userName, setUserName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const visibleEntries = expanded ? statusEntries : statusEntries.slice(0, 2);
  const hiddenCount = statusEntries.length - 2;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!statusText.trim() || !userName.trim()) return;
    setSubmitting(true);
    try {
      await onAddStatus(claimId, statusText.trim(), userName.trim());
      setStatusText('');
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-1.5 min-w-0">
      {/* Existing status entries */}
      {visibleEntries.map((entry, i) => (
        <div key={i} className="text-xs leading-relaxed bg-slate-50/70 dark:bg-[#0E1E25]/60 p-2 rounded border border-slate-200/60 dark:border-[#2D3E44]/60">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-0.5">
            <span className="font-medium text-slate-700 dark:text-slate-300">{entry.user_name}</span>
            <span className="text-[10px] font-mono">{formatDateTime(entry.created_at)}</span>
          </div>
          <div className="text-slate-800 dark:text-slate-200">{entry.status_text}</div>
        </div>
      ))}

      {!expanded && hiddenCount > 0 && (
        <button
          onClick={() => setExpanded(true)}
          className="text-xs text-teal-600 dark:text-[#00C7B7] hover:underline font-medium cursor-pointer"
        >
          ▾ Show {hiddenCount} more
        </button>
      )}
      {expanded && hiddenCount > 0 && (
        <button
          onClick={() => setExpanded(false)}
          className="text-xs text-teal-600 dark:text-[#00C7B7] hover:underline font-medium cursor-pointer"
        >
          ▴ Collapse history
        </button>
      )}

      {/* Add status form */}
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-[#2D3E44] mt-1.5">
        <div className="flex items-center gap-1 flex-1 min-w-0">
          <QuickStatusPresets onSelect={setStatusText} />
          <EmojiPickerButton onSelect={(emoji) => setStatusText((prev) => `${prev}${emoji}`)} />
          <input
            type="text"
            value={statusText}
            onChange={(e) => setStatusText(e.target.value)}
            placeholder="Add update..."
            className="flex-1 min-w-0 border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
        <NameAutocomplete
          value={userName}
          onChange={setUserName}
          names={names}
          placeholder="Select..."
          className="w-28 sm:w-32 !px-2 !py-1 text-xs"
        />
        <button
          type="submit"
          disabled={!statusText.trim() || !userName.trim() || submitting}
          className="px-2.5 py-1 text-xs font-semibold text-slate-900 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-40 transition shrink-0 cursor-pointer"
        >
          {submitting ? '...' : 'Post'}
        </button>
      </form>
    </div>
  );
}
