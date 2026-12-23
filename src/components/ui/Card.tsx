import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight } from 'lucide-react';
import type { Tone } from '../../lib/format';
import { cx, iconTone } from './tones';

export interface CardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  padded?: boolean;
  children?: ReactNode;
}

export function Card({ title, subtitle, actions, className, bodyClassName, padded = true, children }: CardProps) {
  return (
    <section className={cx('rounded-2xl border border-slate-200/70 bg-white shadow-sm', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx(padded && 'p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

export interface StatCardProps {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  hint?: ReactNode;
  to?: string;
}

export function StatCard({ label, value, icon: Icon, tone = 'orange', hint, to }: StatCardProps) {
  const body = (
    <div className="group relative flex h-full items-start gap-4 overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', iconTone[tone])}>
        <Icon size={20} aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className="mt-1 truncate text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</div>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
      {to && (
        <ArrowUpRight
          size={16}
          className="absolute right-4 top-4 text-slate-300 transition group-hover:text-brand-500"
          aria-hidden
        />
      )}
    </div>
  );
  return to ? (
    <Link to={to} className="block h-full rounded-2xl focus-visible:outline-offset-4">
      {body}
    </Link>
  ) : (
    body
  );
}
