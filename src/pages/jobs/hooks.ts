import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type Query } from '../../lib/api';

export interface AllPages<T> {
  rows: T[];
  /** Total rows the server reported for the query. */
  total: number;
  loading: boolean;
  error: ApiError | null;
  /** True when more rows exist than were loaded (`maxPages` × 100). */
  truncated: boolean;
  reload: () => void;
}

const PAGE_SIZE = 100;

/**
 * Loads every page of a paginated list endpoint (100 rows per request, at most
 * `maxPages` requests). Used where a whole set must be grouped client-side: the
 * progress board, technician workload and the booking week calendar.
 */
export function useAllPages<T>(path: string | null, query?: Query, maxPages = 10): AllPages<T> {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const [error, setError] = useState<ApiError | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [nonce, setNonce] = useState(0);
  const queryKey = JSON.stringify(query ?? {});

  useEffect(() => {
    if (path === null) {
      setRows([]);
      setTotal(0);
      setTruncated(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const base = JSON.parse(queryKey) as Query;
    (async () => {
      try {
        const all: T[] = [];
        let page = 1;
        let totalPages = 1;
        let totalRows = 0;
        do {
          const res = await api.list<T>(path, { ...base, page, limit: PAGE_SIZE });
          if (cancelled) return;
          all.push(...res.data);
          totalPages = res.meta.totalPages;
          totalRows = res.meta.total;
          page += 1;
        } while (page <= totalPages && page <= maxPages);
        setRows(all);
        setTotal(totalRows);
        setTruncated(totalPages > maxPages);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Unexpected error', 0));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [path, queryKey, maxPages, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { rows, total, loading, error, truncated, reload };
}
