/**
 * Strips all whitespace and lowercases a value for space-insensitive search comparison.
 */
export function normalizeSearchValue(val) {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, '').toLowerCase();
}

/**
 * Returns true if any candidate field matches the space-insensitive query.
 */
export function matchesNormalizedSearch(query, fields) {
  const nq = normalizeSearchValue(query);
  if (!nq) return true;
  return fields.some((f) => normalizeSearchValue(f).includes(nq));
}

/**
 * Returns the space-normalized lowercase username query if searchText starts with '@', otherwise null.
 */
export function getMentionQuery(searchText) {
  if (!searchText) return null;
  const trimmed = searchText.trimStart();
  if (!trimmed.startsWith('@')) return null;
  return normalizeSearchValue(trimmed.slice(1));
}
