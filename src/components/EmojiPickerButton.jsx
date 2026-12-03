import { useState, useRef, useEffect, createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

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
 * Compact scrollable popover emoji picker for inserting face/hand emojis into comment/update fields.
 * Uses a portal so table overflow-x-auto containers never clip the menu.
 */
export default function EmojiPickerButton({ onSelect, align = 'left' }) {
  const showEmojis = useContext(EmojiSettingsContext);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: null, bottom: null, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const menuWidth = 224; // w-56
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openBelow = spaceBelow >= 200 || spaceBelow >= spaceAbove;

    const rawLeft = align === 'right' ? rect.right - menuWidth : rect.left;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));

    setPos({
      top: openBelow ? rect.bottom + 6 : null,
      bottom: openBelow ? null : window.innerHeight - rect.top + 6,
      left,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleClickOutside = (e) => {
      if (
        btnRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align]);

  if (!showEmojis) return null;

  return (
    <div className="relative inline-block shrink-0">
      <button
        ref={btnRef}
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

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: pos.top !== null ? `${pos.top}px` : undefined,
            bottom: pos.bottom !== null ? `${pos.bottom}px` : undefined,
            left: `${pos.left}px`,
          }}
          className="z-[9999] w-56 max-h-48 overflow-y-auto p-2 bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-xl shadow-2xl grid grid-cols-6 gap-1"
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
        </div>,
        document.body
      )}
    </div>
  );
}
