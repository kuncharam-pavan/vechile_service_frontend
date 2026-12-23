import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, type PageMeta, type Query } from './api';
import { useToast } from '../components/ui/Toast';

function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError(e instanceof Error ? e.message : 'Unexpected error', 0);
}

/** Fetches `path` (skipped when null) and refetches when the path or query changes. */
export function useQuery<T>(path: string | null, query?: Query) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);
  const queryKey = JSON.stringify(query ?? {});

  useEffect(() => {
    if (path === null) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .get<T>(path, JSON.parse(queryKey) as Query)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(toApiError(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, queryKey, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, loading, error, reload, setData: setData as (d: T) => void };
}

/** Paginated list fetch: `{ rows, meta }`. */
export function useList<T>(path: string | null, query?: Query) {
  const [rows, setRows] = useState<T[]>([]);
  const [meta, setMeta] = useState<PageMeta | undefined>(undefined);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);
  const queryKey = JSON.stringify(query ?? {});

  useEffect(() => {
    if (path === null) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .list<T>(path, JSON.parse(queryKey) as Query)
      .then((res) => {
        if (cancelled) return;
        setRows(res.data);
        setMeta(res.meta);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(toApiError(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, queryKey, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { rows, meta, loading, error, reload };
}

export interface MutationOptions<R> {
  success?: string | ((r: R) => string);
  onSuccess?: (r: R) => void;
}

/** Wraps a write call with loading state and toasts. `run` resolves undefined on failure. */
export function useMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>, opts?: MutationOptions<R>) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const fnRef = useRef(fn);
  const optsRef = useRef(opts);
  fnRef.current = fn;
  optsRef.current = opts;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (...args: A): Promise<R | undefined> => {
      setLoading(true);
      setError(null);
      try {
        const result = await fnRef.current(...args);
        const o = optsRef.current;
        if (o?.success) toast.success(typeof o.success === 'function' ? o.success(result) : o.success);
        o?.onSuccess?.(result);
        return result;
      } catch (e) {
        const err = toApiError(e);
        if (mounted.current) setError(err);
        toast.error(err.errors && err.errors.length > 1 ? `${err.message} (+${err.errors.length - 1} more)` : err.message);
        return undefined;
      } finally {
        if (mounted.current) setLoading(false);
      }
    },
    [toast],
  );

  return { run, loading, error };
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Options for selects, loaded from a list endpoint (first 100 rows). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useOptions(path: string, label: (row: any) => string, query?: Query) {
  const { rows, loading } = useList<{ id: string }>(path, { limit: 100, ...(query ?? {}) });
  const labelRef = useRef(label);
  labelRef.current = label;
  const options = rows.map((r) => ({ value: r.id, label: labelRef.current(r) }));
  return { options, loading };
}
