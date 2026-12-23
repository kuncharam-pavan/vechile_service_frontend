export class ApiError extends Error {
  status: number;
  errors?: string[];

  constructor(message: string, status: number, errors?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export interface PageMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Paged<T> {
  data: T[];
  meta: PageMeta;
}

export type Query = Record<string, string | number | boolean | undefined | null>;

export const TOKEN_KEY = 'vsc.token';
const API_BASE = '/api';

function storageOf(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null; // storage disabled (privacy mode)
  }
}

/**
 * The session token lives under one key: in localStorage when the user chose
 * "Keep me signed in" (survives restarts, shared by tabs), otherwise in
 * sessionStorage (ends with the tab). The tab's own session wins when both exist.
 */
export const tokenStore = {
  get(): string | null {
    try {
      return storageOf('session')?.getItem(TOKEN_KEY) ?? storageOf('local')?.getItem(TOKEN_KEY) ?? null;
    } catch {
      return null;
    }
  },
  set(t: string, remember = true): void {
    try {
      const keep = storageOf(remember ? 'local' : 'session');
      const drop = storageOf(remember ? 'session' : 'local');
      drop?.removeItem(TOKEN_KEY);
      keep?.setItem(TOKEN_KEY, t);
    } catch {
      /* storage unavailable — the session lasts until the page is closed */
    }
  },
  /** True when the current token is kept across browser restarts. */
  remembered(): boolean {
    try {
      return !storageOf('session')?.getItem(TOKEN_KEY) && Boolean(storageOf('local')?.getItem(TOKEN_KEY));
    } catch {
      return false;
    }
  },
  clear(): void {
    try {
      storageOf('local')?.removeItem(TOKEN_KEY);
      storageOf('session')?.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Registered by AuthProvider: called when an authenticated request comes back 401. */
export function setUnauthorizedHandler(fn: UnauthorizedHandler | null) {
  unauthorizedHandler = fn;
}

export function buildQuery(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.append(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  meta?: PageMeta;
  message?: string;
  errors?: string[];
  statusCode?: number;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  query?: Query,
): Promise<{ data: T; meta?: PageMeta }> {
  const token = tokenStore.get();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}${buildQuery(query)}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and that the API is running.', 0);
  }

  let json: Envelope<T> | null = null;
  const text = await res.text();
  if (text) {
    try {
      json = JSON.parse(text) as Envelope<T>;
    } catch {
      json = null;
    }
  }

  if (!res.ok || !json || json.success === false) {
    if (res.status === 401 && token) unauthorizedHandler?.();
    const message =
      json?.message ??
      (res.status >= 500 ? 'The server ran into a problem. Please try again.' : `Request failed (${res.status})`);
    throw new ApiError(message, res.status, json?.errors);
  }

  return { data: json.data as T, meta: json.meta };
}

export const api = {
  async get<T>(path: string, query?: Query): Promise<T> {
    return (await request<T>('GET', path, undefined, query)).data;
  },
  async list<T>(path: string, query?: Query): Promise<Paged<T>> {
    const { data, meta } = await request<T[]>('GET', path, undefined, query);
    const rows = Array.isArray(data) ? data : [];
    return {
      data: rows,
      meta: meta ?? { total: rows.length, page: 1, limit: rows.length || 10, totalPages: 1 },
    };
  },
  async post<T>(path: string, body?: unknown): Promise<T> {
    return (await request<T>('POST', path, body ?? {})).data;
  },
  async patch<T>(path: string, body?: unknown): Promise<T> {
    return (await request<T>('PATCH', path, body ?? {})).data;
  },
  async put<T>(path: string, body?: unknown): Promise<T> {
    return (await request<T>('PUT', path, body ?? {})).data;
  },
  async del<T>(path: string): Promise<T> {
    return (await request<T>('DELETE', path)).data;
  },
};
