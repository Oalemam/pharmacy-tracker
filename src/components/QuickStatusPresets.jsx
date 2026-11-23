import { useState, useEffect, useRef } from 'react';

export default function QuickStatusPresets({ onSelect }) {
  const [presets, setPresets] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    fetch('/api/presets', { credentials: 'include' })
      .then((r) => r.json())
      .then(setPresets)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  if (presets.length === 0) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#2D3E44] bg-slate-100 dark:bg-[#18282E] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#22353D] transition cursor-pointer"
        title="Quick status presets"
      >
        Presets ▾
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-64 bg-white dark:bg-[#18282E] border border-slate-200 dark:border-[#2D3E44] rounded-lg shadow-xl py-1 max-h-60 overflow-y-auto">
          {presets.map((p) => (
            <button
              key={p.id}
              onClick={() => { onSelect(p.label); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/40 hover:text-teal-600 dark:hover:text-[#00C7B7] transition cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
