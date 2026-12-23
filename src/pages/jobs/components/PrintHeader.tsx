import type { ReactNode } from 'react';
import type { WorkshopSettings } from '../types';

/** Letterhead for printed documents: workshop details on the left, document identity on the right. */
export function PrintHeader({
  settings,
  title,
  number,
  meta,
}: {
  settings?: WorkshopSettings;
  title: string;
  number: string;
  meta?: ReactNode;
}) {
  const contact = [settings?.phone, settings?.email].filter(Boolean).join(' · ');
  return (
    <header className="mb-6 flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-4">
      <div className="min-w-0">
        <p className="text-xl font-bold tracking-tight text-slate-900">{settings?.workshopName ?? ''}</p>
        {settings?.tagline && <p className="text-xs text-slate-500">{settings.tagline}</p>}
        {settings?.address && <p className="mt-1 text-xs text-slate-600">{settings.address}</p>}
        {contact && <p className="text-xs text-slate-600">{contact}</p>}
        {settings?.gstNumber && <p className="text-xs text-slate-600">GSTIN: {settings.gstNumber}</p>}
      </div>
      <div className="text-right">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{title}</p>
        <p className="font-mono text-lg font-semibold text-slate-900">{number}</p>
        {meta && <div className="mt-1 text-xs text-slate-600">{meta}</div>}
      </div>
    </header>
  );
}

/** Two signature lines at the foot of a printed document. */
export function PrintSignatures({ left, right }: { left: string; right: string }) {
  return (
    <div className="mt-12 grid grid-cols-2 gap-16 text-xs text-slate-600">
      <div className="border-t border-slate-400 pt-2">{left}</div>
      <div className="border-t border-slate-400 pt-2 text-right">{right}</div>
    </div>
  );
}
