// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

export interface DonutSegment {
  value: number;
  color: string;
  label: string;
}

/** SVG donut chart; the center slot shows the total. */
export function Donut({
  segments,
  thickness = 14,
  gap = 1.5,
  className,
  children,
}: {
  segments: DonutSegment[];
  /** Stroke width in viewBox units (viewBox is 120). */
  thickness?: number;
  /** Gap between segments, in percent of the circumference. */
  gap?: number;
  className?: string;
  children?: ReactNode;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = 60 - thickness / 2;
  const c = 2 * Math.PI * r;
  const visible = segments.filter((s) => s.value > 0);
  const g = visible.length > 1 ? (gap / 100) * c : 0;
  const arcs = visible.map((s, i) => ({
    ...s,
    len: (s.value / total) * c,
    start: visible.slice(0, i).reduce((sum, p) => sum + (p.value / total) * c, 0),
  }));
  return (
    <div className={`relative ${className ?? ''}`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(', ')}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth={thickness} />
        {arcs.map((a) => (
          <circle
            key={a.label}
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth={thickness}
            strokeDasharray={`${Math.max(a.len - g, 0)} ${c}`}
            strokeDashoffset={-a.start}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
