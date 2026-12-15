// Author: RAUSHAN KUMAR CHAUDHARY
import { useId } from 'react';
import { t as tr } from '@/lib/i18n';
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export interface Series {
  key: string;
  color: string;
  values: number[];
  area?: boolean;
}

/**
 * Line/area chart over time: y ticks at 0/50/100 % of `max`, ~5 time labels.
 * Sized by its parent; uses non-scaling strokes so lines stay crisp.
 */
export function TimeSeries({
  times,
  series,
  max,
  yLabel,
  label,
  className,
  ticks = 5,
}: {
  times: string[];
  series: Series[];
  max: number;
  yLabel: (v: number) => string;
  label: string;
  className?: string;
  /** How many time labels under the chart. */
  ticks?: number;
}) {
  const id = useId();
  const n = Math.max(times.length - 1, 1);
  const x = (i: number) => (i / n) * 100;
  const y = (v: number) => 100 - Math.min(1, v / (max || 1)) * 100;
  const every = Math.max(1, Math.round(times.length / ticks));
  return (
    <div className={`relative ${className ?? ''}`}>
      {[1, 0.5, 0].map((f) => (
        <div key={f} className="absolute right-0 left-0 border-t border-white/[0.06]" style={{ top: `${(1 - f) * 100}%` }}>
          <span className="absolute top-[-0.42rem] max-lg:right-[calc(100%+0.2rem)] lg:left-[-2.3rem] lg:w-[2rem] text-right text-[0.6rem] whitespace-nowrap text-ink-2">{yLabel(max * f)}</span>
        </div>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={label}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {series.map((s) => {
          if (s.values.length < 2) return null;
          const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
          return (
            <g key={s.key}>
              {s.area && <path d={`${d} L100,100 L0,100 Z`} fill={`url(#${id}-${s.key})`} />}
              <path d={d} fill="none" stroke={s.color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
      </svg>
      {times.map((t, i) =>
        i % every === 0 ? (
          <span key={t} className="absolute bottom-[-1.2rem] -translate-x-1/2 text-[0.6rem] whitespace-nowrap text-ink-2" style={{ left: `${x(i)}%` }}>
            {hhmm(t)}
          </span>
        ) : null,
      )}
      {!times.length && <span className="absolute inset-0 flex items-center justify-center text-[0.7rem] text-muted">{tr('Collecting samples…')}</span>}
    </div>
  );
}
