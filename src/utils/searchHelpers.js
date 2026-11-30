/**
 * Returns the lowercase username query if searchText starts with '@', otherwise null.
 */
export function getMentionQuery(searchText) {
  if (!searchText || !searchText.startsWith('@')) return null;
  return searchText.slice(1).trim().toLowerCase();
}
