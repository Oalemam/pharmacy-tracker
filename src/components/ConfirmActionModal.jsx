import { useState } from 'react';
import NameAutocomplete from './NameAutocomplete';
import EmojiPickerButton from './EmojiPickerButton';

export default function ConfirmActionModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  requireName = false,
  requireComment = false,
  commentLabel = 'Resolution Note / Comment',
  names = [],
  children,
}) {
  const [userName, setUserName] = useState('');
  const [comment, setComment] = useState('');

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (requireName && !userName.trim()) return;
    onConfirm(userName.trim(), comment.trim());
    setUserName('');
    setComment('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onKeyDown={handleKeyDown}>
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
        {message && <p className="text-xs text-slate-600 dark:text-slate-300">{message}</p>}

        {requireComment && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">{commentLabel}</label>
              <EmojiPickerButton align="right" onSelect={(emoji) => setComment((prev) => `${prev}${emoji}`)} />
            </div>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add final resolution details or note (optional)..."
              className="w-full border border-slate-300 dark:border-[#2D3E44] bg-slate-50 dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-lg p-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
        )}

        {requireName && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Your Name (Sign-off)</label>
            <NameAutocomplete
              value={userName}
              onChange={setUserName}
              names={names}
              required
              className="w-full !text-xs !py-2"
            />
          </div>
        )}

        {children}

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={() => {
              setUserName('');
              setComment('');
              onClose();
            }}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#0E1E25] hover:bg-slate-200 dark:hover:bg-[#22353D] rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={requireName && !userName.trim()}
            className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-[#00C7B7] hover:bg-[#00b0a2] rounded-lg disabled:opacity-40 transition cursor-pointer"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
