import { useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { Button, Card, cx } from '../../../components/ui';

interface ReportSectionProps {
  title: string;
  subtitle?: ReactNode;
  /** Downloads this section as CSV; the button is hidden when omitted. */
  onExport?: () => void;
  exportDisabled?: boolean;
  /** Optional table twin of the chart: adds a Chart / Table switch. */
  table?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A report card with a CSV export and an optional chart/table switch (controls are hidden in print). */
export function ReportSection({ title, subtitle, onExport, exportDisabled, table, actions, className, children }: ReportSectionProps) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <Card
      title={title}
      subtitle={subtitle}
      className={cx('break-inside-avoid', className)}
      actions={
        (onExport || table || actions) && (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {actions}
            {table && (
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label={`${title} view`}>
                {(['chart', 'table'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cx(
                      'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition',
                      view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}
            {onExport && (
              <Button size="sm" variant="outline" icon={Download} onClick={onExport} disabled={exportDisabled} aria-label={`Export ${title} as CSV`}>
                CSV
              </Button>
            )}
          </div>
        )
      }
    >
      {table && view === 'table' ? table : children}
    </Card>
  );
}

export interface SimpleColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
}

/** Compact, borderless table for report cards; scrolls horizontally on small screens. */
export function SimpleTable<T>({
  columns,
  rows,
  rowKey,
  empty = 'No data for this period',
}: {
  columns: SimpleColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  empty?: string;
}) {
  if (rows.length === 0) {
    return <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">{empty}</p>;
  }
  return (
    <div className="scrollbar-thin -mx-5 overflow-x-auto px-5">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cx(
                  'whitespace-nowrap pb-2 pr-4 text-xs font-semibold uppercase tracking-wide text-slate-500 last:pr-0',
                  c.align === 'right' ? 'text-right' : 'text-left',
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)}>
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cx(
                    'whitespace-nowrap py-2.5 pr-4 text-slate-700 last:pr-0',
                    c.align === 'right' ? 'text-right tabular-nums' : 'text-left',
                  )}
                >
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
