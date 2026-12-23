import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { AlertCircle, CheckCircle2, ClipboardCheck, Info, PackageCheck, ReceiptIndianRupee } from 'lucide-react';
import { BRAND_ICON } from '../../components/layout/nav';
import { useBranding, useDocumentTitle } from '../../components/layout/workshop';
import { Photo } from '../../components/media/photos';
import { cx } from '../../components/ui';
import { passwordStrength } from '../../auth/password';

const FEATURES: { icon: LucideIcon; text: string }[] = [
  { icon: ClipboardCheck, text: 'Job cards from check-in to delivery' },
  { icon: PackageCheck, text: 'Live spare-parts stock and purchasing' },
  { icon: ReceiptIndianRupee, text: 'GST invoices, payments and refunds' },
];

/** Split-screen frame for the public account screens: form on the left, workshop photo on the right. */
export function AuthLayout({
  pageTitle,
  title,
  subtitle,
  photo,
  photoAlt,
  children,
}: {
  pageTitle: string;
  title: ReactNode;
  subtitle?: ReactNode;
  photo: string;
  photoAlt: string;
  children: ReactNode;
}) {
  const { workshopName, tagline } = useBranding();
  useDocumentTitle(pageTitle, workshopName);
  const BrandIcon = BRAND_ICON;

  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14 xl:px-20">
        <Link to="/login" className="flex w-fit items-center gap-3 rounded-xl">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-950 text-brand-400 shadow-sm">
            <BrandIcon size={21} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold tracking-tight text-slate-900">{workshopName}</span>
            {tagline && <span className="block text-xs text-slate-500">{tagline}</span>}
          </span>
        </Link>

        <main className="flex flex-1 items-center py-10">
          <div className="mx-auto w-full max-w-[400px] animate-slide-up">
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-slate-900">{title}</h1>
            {subtitle && <p className="mt-2 text-sm leading-relaxed text-slate-500">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </main>

        <footer className="text-xs text-slate-400">
          © {new Date().getFullYear()} {workshopName}. Staff access only.
        </footer>
      </div>

      <aside className="relative hidden overflow-hidden bg-ink-950 lg:block" aria-hidden>
        <Photo src={photo} alt={photoAlt} fallback="hero" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/45 to-ink-950/5" />
        <div className="absolute inset-x-0 bottom-0 p-12 xl:p-16">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-300">{workshopName}</p>
          <p className="mt-3 max-w-lg text-3xl font-semibold leading-tight tracking-tight text-white xl:text-4xl">
            {tagline || 'Every vehicle, every job card, one workshop system.'}
          </p>
          <ul className="mt-8 grid max-w-lg gap-3">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-slate-200">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-brand-300 ring-1 ring-white/10">
                  <Icon size={16} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

const ALERT_STYLES = {
  error: { icon: AlertCircle, box: 'border-rose-200 bg-rose-50 text-rose-800', iconClass: 'text-rose-500' },
  info: { icon: Info, box: 'border-sky-200 bg-sky-50 text-sky-900', iconClass: 'text-sky-500' },
  success: { icon: CheckCircle2, box: 'border-emerald-200 bg-emerald-50 text-emerald-900', iconClass: 'text-emerald-500' },
} as const;

export function AuthAlert({ kind, title, children }: { kind: keyof typeof ALERT_STYLES; title?: ReactNode; children?: ReactNode }) {
  const s = ALERT_STYLES[kind];
  const Icon = s.icon;
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-xl border px-4 py-3 text-sm animate-fade-in', s.box)}>
      <Icon size={18} className={cx('mt-0.5 shrink-0', s.iconClass)} aria-hidden />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}

const METER_COLORS = ['bg-slate-200', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600'];

/** Strength bar + requirement checklist for new passwords. */
export function PasswordMeter({ password, id }: { password: string; id?: string }) {
  const s = passwordStrength(password);
  return (
    <div id={id} className="space-y-2" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden>
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={cx('h-1.5 rounded-full transition-colors duration-300', s.score >= step ? METER_COLORS[s.score] : 'bg-slate-200')}
            />
          ))}
        </div>
        <span className="w-16 text-right text-xs font-medium text-slate-600">{s.label || ' '}</span>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
        {s.checks.map((c) => (
          <li key={c.label} className={cx('flex items-center gap-1.5 text-xs', c.met ? 'text-emerald-700' : 'text-slate-500')}>
            <CheckCircle2 size={13} className={c.met ? 'text-emerald-500' : 'text-slate-300'} aria-hidden />
            <span>
              {c.label}
              <span className="sr-only">{c.met ? ' (met)' : ' (not met)'}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
