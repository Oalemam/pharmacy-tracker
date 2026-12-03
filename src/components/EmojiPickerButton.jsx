import { useState, useRef, useEffect, createContext, useContext } from 'react';

export const EmojiSettingsContext = createContext(true);

const EMOJI_LIST = [
  // Faces
  '😀', '😃', '😄', '😁', '😅', '😂',
  '🙂', '😉', '😊', '😍', '🥰', '😘',
  '🤔', '🤨', '😐', '😑', '🙄', '😮',
  '😣', '😢', '😭', '😤', '😠', '😷',
  // Hands
  '👍', '👎', '👌', '✌️', '🤞', '👏',
  '🙌', '👐', '🤲', '🙏', '🤝', '👋',
];

/**
 * Compact popover emoji picker button for inserting face/hand emojis into comment/update fields.
 */
export default function EmojiPickerButton({ onSelect, align = 'left' }) {
  const showEmojis = useContext(EmojiSettingsContext);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!showEmojis) return null;

  return (
    <div className="relative inline-block shrink-0" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        title="Insert emoji"
        aria-label="Insert emoji"
        className={`px-1.5 py-1 text-xs rounded-lg border transition cursor-pointer flex items-center justify-center ${
          open
            ? 'border-teal-500 bg-teal-500/10 text-teal-600 dark:text-[#00C7B7]'
            : 'border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#0E1E25] text-slate-500 hover:border-teal-500/50'
        }`}
      >
        <span className="leading-none">😊</span>
      </button>

      {open && (
        <div
          className={`absolute z-50 bottom-full mb-1.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          } w-52 p-2 bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-xl shadow-2xl grid grid-cols-6 gap-1`}
        >
          {EMOJI_LIST.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSelect?.(emoji);
                setOpen(false);
              }}
              className="p-1.5 text-sm rounded-lg hover:bg-slate-100 dark:hover:bg-[#22353D] transition cursor-pointer flex items-center justify-center"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
