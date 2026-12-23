import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cx } from '../../../components/ui';

const variants = {
  primary: 'bg-brand-500 text-white shadow-sm shadow-brand-500/25 hover:bg-brand-600 active:bg-brand-700',
  outline: 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
} as const;

const sizes = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
} as const;

interface Props {
  to: string;
  children: ReactNode;
  icon?: LucideIcon;
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  className?: string;
}

/** Router link styled like the shared Button, for actions that navigate. */
export function LinkButton({ to, children, icon: Icon, variant = 'outline', size = 'md', className }: Props) {
  return (
    <Link
      to={to}
      className={cx(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {Icon && <Icon size={size === 'sm' ? 14 : 18} aria-hidden />}
      {children}
    </Link>
  );
}

export default LinkButton;
