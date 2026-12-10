'use client';

import { useCallback, useMemo, useState } from 'react';

/**
 * Paging + search + filter state for list pages. Changing anything other
 * than the page sends the admin back to page 1.
 */
export function useListState<F extends Record<string, string>>(initialFilters: F, options: { search?: string; limit?: number } = {}) {
  const [page, setPage] = useState(1);
  const [limit, setLimitState] = useState(options.limit ?? 25);
  const [search, setSearchState] = useState(options.search ?? '');
  const [filters, setFilters] = useState<F>(initialFilters);
  const [sort, setSortState] = useState<{ by: string; order: 'asc' | 'desc' } | null>(null);

  const setSearch = useCallback((value: string) => {
    setSearchState(value);
    setPage(1);
  }, []);
  const setFilter = useCallback(<K extends keyof F>(key: K, value: F[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }, []);
  const setLimit = useCallback((value: number) => {
    setLimitState(value);
    setPage(1);
  }, []);
  const toggleSort = useCallback((by: string) => {
    setSortState((current) => (current?.by === by ? { by, order: current.order === 'asc' ? 'desc' : 'asc' } : { by, order: 'asc' }));
    setPage(1);
  }, []);
  const reset = useCallback(() => {
    setFilters(initialFilters);
    setSearchState('');
    setPage(1);
    // initialFilters is a literal at the call site; resetting to its first value is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const params = useMemo(
    () => ({ page, limit, search: search || undefined, ...(sort ? { sortBy: sort.by, sortOrder: sort.order } : {}), ...filters }),
    [page, limit, search, sort, filters],
  );
  const isFiltered = search !== '' || Object.entries(filters).some(([key, value]) => value !== initialFilters[key]);

  return { page, setPage, limit, setLimit, search, setSearch, filters, setFilter, sort, toggleSort, reset, params, isFiltered };
}
