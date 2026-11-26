import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

let cachedPresets = null;
let presetsPromise = null;

function loadPresetsOnce() {
  if (cachedPresets) return Promise.resolve(cachedPresets);
  if (!presetsPromise) {
    presetsPromise = fetch('/api/presets', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        cachedPresets = Array.isArray(data) ? data : [];
        return cachedPresets;
      })
      .catch(() => {
        presetsPromise = null;
        return [];
      });
  }
  return presetsPromise;
}

export function invalidatePresetsCache() {
  cachedPresets = null;
  presetsPromise = null;
}

export function seedPresetsCache(list) {
  if (Array.isArray(list) && list.length > 0) {
    cachedPresets = list;
    presetsPromise = Promise.resolve(list);
  }
}

export default function QuickStatusPresets({ onSelect }) {
  const [presets, setPresets] = useState(() => cachedPresets || []);
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState({});
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    let active = true;
    loadPresetsOnce().then((data) => {
      if (active) setPresets(data);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };

    if (open) {
      document.addEventListener('mousedown', handleOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [open]);

  const toggleMenu = () => {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const menuHeight = 220; // approximate max height
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < menuHeight && rect.top > menuHeight;

      const top = openUpward
        ? rect.top - menuHeight - 4
        : rect.bottom + 4;

      setMenuStyle({
        position: 'fixed',
        top: `${Math.max(8, top)}px`,
        left: `${Math.max(8, Math.min(window.innerWidth - 270, rect.left))}px`,
        width: '260px',
        maxHeight: `${menuHeight}px`,
        zIndex: 9999999,
      });
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  if (presets.length === 0) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        className="px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-slate-100 dark:bg-[#18282E] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#22353D] transition cursor-pointer shrink-0"
        title="Quick status presets"
      >
        Presets ▾
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className="bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-xl shadow-2xl py-1.5 overflow-y-auto text-xs"
          >
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelect(p.label);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/40 hover:text-teal-600 dark:hover:text-[#00C7B7] transition cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
