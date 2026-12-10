export const DEFAULT_CLAIM_FILTERS = [
  { key: 'high_cost', label: 'High Cost', color: 'rose', builtin: true },
  { key: 'hdm', label: 'HDM', color: 'sky', builtin: true },
];

export const FILTER_COLOR_OPTIONS = ['rose', 'sky', 'amber', 'indigo', 'emerald', 'teal', 'purple', 'orange'];

export const FILTER_COLOR_STYLES = {
  rose: {
    dot: 'bg-rose-500',
    badge: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
  },
  sky: {
    dot: 'bg-sky-500',
    badge: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  },
  amber: {
    dot: 'bg-amber-500',
    badge: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  },
  indigo: {
    dot: 'bg-indigo-500',
    badge: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
  },
  emerald: {
    dot: 'bg-emerald-500',
    badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  teal: {
    dot: 'bg-teal-500',
    badge: 'border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-[#00C7B7]',
  },
  purple: {
    dot: 'bg-purple-500',
    badge: 'border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400',
  },
  orange: {
    dot: 'bg-orange-500',
    badge: 'border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400',
  },
};

export function getFilterColorStyle(color) {
  return FILTER_COLOR_STYLES[color] || FILTER_COLOR_STYLES.teal;
}

/**
 * Merge chain-configured filters with the built-in defaults so high_cost and hdm
 * are always present (with any admin-customized labels/colors) alongside custom filters.
 */
export function mergeClaimFilters(rawFilters = []) {
  const defaultMap = Object.fromEntries(DEFAULT_CLAIM_FILTERS.map((f) => [f.key, f]));
  const result = [];
  const seen = new Set();

  (Array.isArray(rawFilters) ? rawFilters : []).forEach((item) => {
    if (!item || !item.key || seen.has(item.key)) return;
    seen.add(item.key);
    const def = defaultMap[item.key];
    result.push({
      key: item.key,
      label: (item.label || def?.label || item.key).trim(),
      color: item.color || def?.color || 'teal',
      builtin: Boolean(def),
    });
  });

  DEFAULT_CLAIM_FILTERS.forEach((def) => {
    if (!seen.has(def.key)) {
      result.push({ ...def });
    }
  });

  return result;
}

export function claimMatchesFilter(claim, filterKey) {
  if (!claim) return false;
  if (filterKey === 'high_cost') return Boolean(claim.is_high_cost);
  if (filterKey === 'hdm') return Boolean(claim.is_hdm);
  return Array.isArray(claim.tags) && claim.tags.includes(filterKey);
}

export function getClaimActiveFilters(claim, filters = DEFAULT_CLAIM_FILTERS) {
  return (filters || DEFAULT_CLAIM_FILTERS).filter((f) => claimMatchesFilter(claim, f.key));
}
