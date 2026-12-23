import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ApiError, PageMeta } from '../../lib/api';
import { num } from '../../lib/format';
import { EmptyState, ErrorState, Skeleton } from './Misc';
import { cx } from './tones';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  className?: string;
  align?: 'left' | 'right' | 'center';
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  error?: ApiError | null;
  onRetry?: () => void;
  rowKey?: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: { title: string; description?: string; action?: ReactNode };
  meta?: PageMeta;
  onPageChange?: (page: number) => void;
  className?: string;
}

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' };

function cellValue<T>(row: T, col: Column<T>): ReactNode {
  if (col.render) return col.render(row);
  const v = (row as Record<string, unknown>)[col.key];
  if (v === null || v === undefined || v === '') return <span className="text-slate-400">—</span>;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v);
}

export function DataTable<T>({
  columns,
  rows,
  loading = false,
  error = null,
  onRetry,
  rowKey,
  onRowClick,
  empty,
  meta,
  onPageChange,
  className,
}: DataTableProps<T>) {
  const keyOf = (row: T, i: number) =>
    rowKey ? rowKey(row) : String((row as { id?: string }).id ?? i);
  const showSkeleton = loading && rows.length === 0;

  return (
    <div className={cx('overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm', className)}>
      {error && rows.length === 0 ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : (
        <div className="scrollbar-thin relative overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cx(
                      'whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500',
                      alignClass[col.align ?? 'left'],
                      col.className,
                    )}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={cx('divide-y divide-slate-100', loading && rows.length > 0 && 'opacity-60 transition-opacity')}>
              {showSkeleton
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={`sk-${i}`}>
                      {columns.map((col) => (
                        <td key={col.key} className="px-4 py-3.5">
                          <Skeleton className="h-4 w-full max-w-[160px]" />
                        </td>
                      ))}
                    </tr>
                  ))
                : rows.map((row, i) => (
                    <tr
                      key={keyOf(row, i)}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.key === 'Enter') onRowClick(row);
                            }
                          : undefined
                      }
                      tabIndex={onRowClick ? 0 : undefined}
                      className={cx(
                        'transition-colors',
                        onRowClick && 'cursor-pointer hover:bg-brand-50/40 focus:bg-brand-50/40 focus:outline-none',
                      )}
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={cx('whitespace-nowrap px-4 py-3 text-slate-700', alignClass[col.align ?? 'left'], col.className)}
                        >
                          {cellValue(row, col)}
                        </td>
                      ))}
                    </tr>
                  ))}
            </tbody>
          </table>
          {!loading && rows.length === 0 && (
            <EmptyState
              title={empty?.title ?? 'No records yet'}
              description={empty?.description}
              action={empty?.action}
            />
          )}
        </div>
      )}
      {meta && onPageChange && meta.total > 0 && <Pagination meta={meta} onPageChange={onPageChange} />}
    </div>
  );
}

export function Pagination({ meta, onPageChange }: { meta: PageMeta; onPageChange: (page: number) => void }) {
  const from = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.page * meta.limit, meta.total);
  const pages = pageWindow(meta.page, meta.totalPages);
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm sm:flex-row">
      <p className="text-slate-500">
        Showing <span className="font-medium text-slate-700">{num(from)}</span>–
        <span className="font-medium text-slate-700">{num(to)}</span> of{' '}
        <span className="font-medium text-slate-700">{num(meta.total)}</span>
      </p>
      <nav className="flex items-center gap-1" aria-label="Pagination">
        <button
          type="button"
          onClick={() => onPageChange(meta.page - 1)}
          disabled={meta.page <= 1}
          aria-label="Previous page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeft size={16} />
        </button>
        {pages.map((p, i) =>
          p === '…' ? (
            <span key={`gap-${i}`} className="px-1 text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-current={p === meta.page ? 'page' : undefined}
              className={cx(
                'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm font-medium tabular-nums',
                p === meta.page ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => onPageChange(meta.page + 1)}
          disabled={meta.page >= meta.totalPages}
          aria-label="Next page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronRight size={16} />
        </button>
      </nav>
    </div>
  );
}

function pageWindow(current: number, total: number): Array<number | '…'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: Array<number | '…'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push('…');
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push('…');
  out.push(total);
  return out;
}
