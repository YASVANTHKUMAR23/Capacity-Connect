import { useMemo } from 'react';

/**
 * Word-by-word case-insensitive partial matcher.
 * Every space-separated token in `query` must match at least one of the extracted fields.
 */
export function matchesLiveSearch<T>(
  item: T,
  query: string,
  getFields: (item: T) => Array<string | number | null | undefined>,
): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const haystack = getFields(item)
    .filter((v) => v !== null && v !== undefined)
    .map((v) => String(v).toLowerCase())
    .join(' ');

  return tokens.every((token) => haystack.includes(token));
}

export function useLiveSearch<T>(
  items: T[],
  query: string,
  getFields: (item: T) => Array<string | number | null | undefined>,
): T[] {
  return useMemo(() => {
    if (!query.trim()) return items;
    return items.filter((item) => matchesLiveSearch(item, query, getFields));
  }, [items, query, getFields]);
}
