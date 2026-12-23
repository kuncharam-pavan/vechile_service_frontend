import { Ban, Check, Pause } from 'lucide-react';
import type { ServiceStatus } from '../types';
import { LIFECYCLE, lifecycleIndex } from '../utils';

/** Horizontal progress stepper across the full job-card lifecycle. */
export function LifecycleStepper({ status }: { status: ServiceStatus }) {
  const current = lifecycleIndex(status);
  const cancelled = status === 'CANCELLED';
  const onHold = status === 'ON_HOLD';

  return (
    <div className="overflow-x-auto pb-1">
      <ol className="flex min-w-[720px] items-start" aria-label="Job progress">
        {LIFECYCLE.map((step, i) => {
          const done = !cancelled && i < current;
          const isCurrent = !cancelled && i === current;
          return (
            <li key={step.status} className="relative flex flex-1 flex-col items-center text-center">
              {i > 0 && (
                <span
                  aria-hidden
                  className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${
                    done || isCurrent ? 'bg-brand-500' : 'bg-slate-200'
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-semibold transition ${
                  done
                    ? 'border-brand-500 bg-brand-500 text-white'
                    : isCurrent
                      ? onHold
                        ? 'border-amber-500 bg-amber-50 text-amber-600 ring-4 ring-amber-500/15'
                        : 'border-brand-500 bg-white text-brand-600 ring-4 ring-brand-500/15'
                      : 'border-slate-200 bg-white text-slate-400'
                }`}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {done ? (
                  <Check className="h-4 w-4" />
                ) : isCurrent && onHold ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : cancelled ? (
                  <Ban className="h-3.5 w-3.5" />
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={`mt-2 px-1 text-[11px] font-medium leading-tight sm:text-xs ${
                  isCurrent ? 'text-slate-900' : done ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {isCurrent && onHold ? 'On hold' : step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
