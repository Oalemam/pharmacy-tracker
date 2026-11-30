export default function NameAutocomplete({
  value,
  onChange,
  names = [],
  placeholder = 'Select name...',
  required = false,
  className = '',
}) {
  const widthClasses = className
    .split(/\s+/)
    .filter((c) => /^(?:sm:|md:|lg:|xl:|2xl:)?w-\S+$/.test(c))
    .join(' ');
  const selectClasses = className
    .split(/\s+/)
    .filter((c) => !/^(?:sm:|md:|lg:|xl:|2xl:)?w-\S+$/.test(c))
    .join(' ');
  const widthClass = widthClasses || 'w-auto';

  return (
    <div className={`relative inline-block ${widthClass}`}>
      <select
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={`w-full appearance-none border border-slate-300 dark:border-[#2D3E44] bg-white dark:bg-[#0E1E25] text-slate-900 dark:text-slate-100 rounded-lg pl-2.5 pr-7 py-2 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-teal-500 focus:border-teal-500 transition cursor-pointer ${
          !value ? 'text-slate-400 dark:text-slate-500' : ''
        } ${selectClasses}`}
      >
        <option value="" disabled className="text-slate-400 dark:text-slate-500">
          {placeholder}
        </option>
        {value && !names.includes(value) && (
          <option key={value} value={value} className="text-slate-900 dark:text-slate-100 bg-white dark:bg-[#18282E]">
            {value}
          </option>
        )}
        {names.map((name) => (
          <option
            key={name}
            value={name}
            className="text-slate-900 dark:text-slate-100 bg-white dark:bg-[#18282E]"
          >
            {name}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2 text-slate-400 dark:text-slate-500">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
}
