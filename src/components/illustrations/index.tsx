import { useId } from 'react';

/* All artwork is inline SVG: crisp at any size, themable and never "broken". */

interface ArtProps {
  className?: string;
  title?: string;
}

/** Premium sedan side profile with gradient paint, glass reflections and alloy wheels. */
export function CarIllustration({ className, title = 'Car illustration', paint = 'brand' }: ArtProps & { paint?: 'brand' | 'graphite' | 'white' }) {
  const id = useId().replace(/:/g, '');
  const paints = {
    brand: ['#ff9f78', '#f2602b', '#b63713'],
    graphite: ['#64748b', '#334155', '#0f172a'],
    white: ['#ffffff', '#e2e8f0', '#94a3b8'],
  }[paint];
  return (
    <svg viewBox="0 0 480 200" className={className} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={`${id}-paint`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={paints[0]} />
          <stop offset="0.45" stopColor={paints[1]} />
          <stop offset="1" stopColor={paints[2]} />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#dbeafe" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#64748b" stopOpacity="0.9" />
          <stop offset="1" stopColor="#1e293b" />
        </linearGradient>
        <radialGradient id={`${id}-rim`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="0.6" stopColor="#cbd5e1" />
          <stop offset="1" stopColor="#64748b" />
        </radialGradient>
        <radialGradient id={`${id}-shadow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#0f172a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="245" cy="184" rx="225" ry="14" fill={`url(#${id}-shadow)`} />
      {/* body */}
      <path
        d="M34 142c0-17 10-27 28-30l78-9c21-26 52-43 92-45h66c34 1 58 14 80 36l36 6c27 4 42 17 44 37l1 13c0 8-6 14-14 14H48c-8 0-14-6-14-14z"
        fill={`url(#${id}-paint)`}
      />
      {/* lower sill shade */}
      <path d="M40 150h418v6c0 6-5 10-11 10H52c-7 0-12-4-12-10z" fill="#0f172a" opacity="0.18" />
      {/* shoulder highlight */}
      <path d="M70 118l84-9c22-25 50-38 84-40" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
      {/* glass */}
      <path d="M152 106c18-22 42-35 76-37h28v37z" fill={`url(#${id}-glass)`} />
      <path d="M266 69h22c30 1 50 12 68 32l3 4-93 1z" fill={`url(#${id}-glass)`} />
      <path d="M170 98c10-12 24-20 44-23" stroke="#fff" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" fill="none" />
      {/* pillars + door lines */}
      <path d="M258 68v40M262 108v40" stroke="#0f172a" strokeOpacity="0.35" strokeWidth="2" />
      <path d="M150 112c0 14 2 26 6 36" stroke="#0f172a" strokeOpacity="0.25" strokeWidth="2" fill="none" />
      <rect x="226" y="118" width="18" height="4" rx="2" fill="#0f172a" opacity="0.35" />
      <rect x="320" y="118" width="18" height="4" rx="2" fill="#0f172a" opacity="0.35" />
      {/* lights */}
      <path d="M440 120c6 1 11 5 13 11l-20-1c-3-5 1-10 7-10z" fill="#fef3c7" />
      <path d="M36 128c4-6 10-8 18-8v12H36z" fill="#ef4444" />
      {/* wheels */}
      {[130, 372].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="156" r="34" fill="#0f172a" />
          <circle cx={cx} cy="156" r="31" fill="#1e293b" />
          <circle cx={cx} cy="156" r="22" fill={`url(#${id}-rim)`} />
          {[0, 72, 144, 216, 288].map((a) => (
            <rect
              key={a}
              x={cx - 2.5}
              y="138"
              width="5"
              height="16"
              rx="2.5"
              fill="#475569"
              transform={`rotate(${a} ${cx} 156)`}
            />
          ))}
          <circle cx={cx} cy="156" r="6" fill="#334155" />
          <circle cx={cx} cy="156" r="2.5" fill="#e2e8f0" />
        </g>
      ))}
    </svg>
  );
}

/** Workshop bay: hydraulic lift, raised car, tool wall and warm lighting. */
export function GarageIllustration({ className, title = 'Workshop illustration' }: ArtProps) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 520 320" className={className} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="1" stopColor="#0f172a" />
        </linearGradient>
        <radialGradient id={`${id}-lamp`} cx="0.5" cy="0" r="0.8">
          <stop offset="0" stopColor="#fbbf24" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="520" height="320" rx="24" fill={`url(#${id}-wall)`} />
      <rect x="0" y="250" width="520" height="70" fill="#0b1220" />
      <path d="M0 250h520" stroke="#334155" strokeWidth="2" />
      {/* lamps */}
      {[130, 390].map((x) => (
        <g key={x}>
          <path d={`M${x - 70} 30 L${x + 70} 30 L${x + 150} 250 L${x - 150} 250 Z`} fill={`url(#${id}-lamp)`} />
          <rect x={x - 40} y="22" width="80" height="8" rx="4" fill="#fde68a" />
        </g>
      ))}
      {/* tool wall */}
      <rect x="28" y="60" width="120" height="90" rx="10" fill="#111827" stroke="#334155" />
      {Array.from({ length: 5 }).map((_, i) => (
        <rect key={i} x={40 + i * 21} y="74" width="6" height={34 + (i % 3) * 10} rx="3" fill={i % 2 ? '#f2602b' : '#94a3b8'} />
      ))}
      <circle cx="60" cy="130" r="9" fill="none" stroke="#94a3b8" strokeWidth="4" />
      <circle cx="96" cy="130" r="9" fill="none" stroke="#f2602b" strokeWidth="4" />
      {/* lift */}
      <rect x="150" y="196" width="10" height="54" fill="#475569" />
      <rect x="370" y="196" width="10" height="54" fill="#475569" />
      <rect x="130" y="190" width="270" height="8" rx="4" fill="#64748b" />
      {/* raised car */}
      <g transform="translate(120 70) scale(0.62)">
        <CarPath />
      </g>
      {/* tyre stack */}
      {[0, 1, 2].map((i) => (
        <ellipse key={i} cx="460" cy={238 - i * 16} rx="34" ry="10" fill="#111827" stroke="#334155" strokeWidth="3" />
      ))}
      {/* oil drum */}
      <rect x="420" y="160" width="40" height="40" rx="6" fill="#f2602b" opacity="0.9" />
      <rect x="420" y="172" width="40" height="4" fill="#b63713" />
      <rect x="420" y="186" width="40" height="4" fill="#b63713" />
    </svg>
  );
}

function CarPath() {
  return (
    <g>
      <path
        d="M34 142c0-17 10-27 28-30l78-9c21-26 52-43 92-45h66c34 1 58 14 80 36l36 6c27 4 42 17 44 37l1 13c0 8-6 14-14 14H48c-8 0-14-6-14-14z"
        fill="#e2e8f0"
      />
      <path d="M152 106c18-22 42-35 76-37h28v37z" fill="#64748b" />
      <path d="M266 69h22c30 1 50 12 68 32l3 4-93 1z" fill="#64748b" />
      <circle cx="130" cy="156" r="32" fill="#0f172a" />
      <circle cx="130" cy="156" r="16" fill="#94a3b8" />
      <circle cx="372" cy="156" r="32" fill="#0f172a" />
      <circle cx="372" cy="156" r="16" fill="#94a3b8" />
    </g>
  );
}

/** Dark hero scene used on the auth screens: glow, grid, road and the car. */
export function HeroBanner({ className, title = 'Apex Auto Care' }: ArtProps) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 800 600"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id={`${id}-glow`} cx="0.7" cy="0.35" r="0.65">
          <stop offset="0" stopColor="#f2602b" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#7c2d12" stopOpacity="0.25" />
          <stop offset="1" stopColor="#0b1220" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-road`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="1" stopColor="#020617" />
        </linearGradient>
        <pattern id={`${id}-grid`} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="#ffffff" strokeOpacity="0.05" />
        </pattern>
      </defs>
      <rect width="800" height="600" fill="#0b1220" />
      <rect width="800" height="600" fill={`url(#${id}-grid)`} />
      <rect width="800" height="600" fill={`url(#${id}-glow)`} />
      {/* gear motif */}
      <g transform="translate(640 140)" opacity="0.18" fill="none" stroke="#fff" strokeWidth="10">
        <circle r="70" />
        <circle r="26" />
        {Array.from({ length: 10 }).map((_, i) => (
          <rect key={i} x="-9" y="-98" width="18" height="26" rx="4" transform={`rotate(${i * 36})`} fill="#fff" stroke="none" />
        ))}
      </g>
      {/* road */}
      <path d="M0 470 L800 430 L800 600 L0 600 Z" fill={`url(#${id}-road)`} />
      <path d="M0 520 L800 482" stroke="#f2602b" strokeOpacity="0.5" strokeWidth="3" strokeDasharray="40 30" />
      {/* speed lines */}
      {[360, 390, 420].map((y, i) => (
        <rect key={y} x={60 + i * 30} y={y} width={160 - i * 30} height="4" rx="2" fill="#fb7a4a" opacity={0.5 - i * 0.12} />
      ))}
      <g transform="translate(250 270) scale(1.15)">
        <CarIllustration paint="brand" title="" />
      </g>
    </svg>
  );
}

export type EmptyKind = 'car' | 'tools' | 'search' | 'calendar' | 'invoice' | 'box';

/** Soft spot illustrations for empty states. */
export function EmptyIllustration({ kind, className }: { kind: EmptyKind; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff4ef" />
          <stop offset="1" stopColor="#f1f5f9" />
        </linearGradient>
      </defs>
      <ellipse cx="80" cy="64" rx="62" ry="50" fill={`url(#${id}-bg)`} />
      <ellipse cx="80" cy="108" rx="44" ry="5" fill="#0f172a" opacity="0.06" />
      {kind === 'car' && (
        <g transform="translate(26 40) scale(0.225)">
          <CarIllustration paint="graphite" title="" />
        </g>
      )}
      {kind === 'tools' && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M58 86l30-30" stroke="#94a3b8" strokeWidth="9" />
          <circle cx="94" cy="50" r="12" stroke="#94a3b8" strokeWidth="7" />
          <path d="M100 86L70 56" stroke="#f2602b" strokeWidth="9" />
          <path d="M62 44l8 12" stroke="#f2602b" strokeWidth="9" />
        </g>
      )}
      {kind === 'search' && (
        <g fill="none" strokeLinecap="round">
          <circle cx="74" cy="58" r="22" stroke="#94a3b8" strokeWidth="7" fill="#fff" />
          <path d="M90 74l18 18" stroke="#f2602b" strokeWidth="9" />
          <path d="M64 52c3-5 7-7 12-8" stroke="#cbd5e1" strokeWidth="4" />
        </g>
      )}
      {kind === 'calendar' && (
        <g>
          <rect x="48" y="34" width="64" height="58" rx="10" fill="#fff" stroke="#94a3b8" strokeWidth="4" />
          <rect x="48" y="34" width="64" height="16" rx="8" fill="#f2602b" />
          {[0, 1, 2].map((r) =>
            [0, 1, 2, 3].map((c) => (
              <rect key={`${r}-${c}`} x={56 + c * 13} y={56 + r * 11} width="8" height="6" rx="2" fill={r === 1 && c === 2 ? '#f2602b' : '#cbd5e1'} />
            )),
          )}
        </g>
      )}
      {kind === 'invoice' && (
        <g>
          <path d="M56 28h48v66l-8-5-8 5-8-5-8 5-8-5-8 5z" fill="#fff" stroke="#94a3b8" strokeWidth="4" strokeLinejoin="round" />
          <rect x="64" y="40" width="32" height="5" rx="2.5" fill="#f2602b" />
          <rect x="64" y="52" width="24" height="4" rx="2" fill="#cbd5e1" />
          <rect x="64" y="61" width="28" height="4" rx="2" fill="#cbd5e1" />
          <rect x="64" y="70" width="18" height="4" rx="2" fill="#cbd5e1" />
        </g>
      )}
      {kind === 'box' && (
        <g strokeLinejoin="round">
          <path d="M80 30l34 14v34L80 94 46 78V44z" fill="#fff" stroke="#94a3b8" strokeWidth="4" />
          <path d="M46 44l34 14 34-14M80 58v36" fill="none" stroke="#94a3b8" strokeWidth="4" />
          <path d="M63 37l34 14" stroke="#f2602b" strokeWidth="5" />
        </g>
      )}
    </svg>
  );
}
