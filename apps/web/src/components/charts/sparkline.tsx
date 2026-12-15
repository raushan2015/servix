// Author: RAUSHAN KUMAR CHAUDHARY
import { useId } from 'react';

/** Axis-less area line, stretched to its parent (resource cards). */
export function Sparkline({
  values,
  color,
  max,
  className,
  label,
}: {
  values: number[];
  color: string;
  max?: number;
  className?: string;
  label: string;
}) {
  const id = useId();
  const top = max ?? Math.max(1, ...values) * 1.15;
  const n = Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => `${(i / n) * 100},${100 - Math.min(1, v / top) * 92}`);
  const line = pts.length > 1 ? `M${pts.join(' L')}` : '';
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={className}
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {line && (
        <>
          <path d={`${line} L100,100 L0,100 Z`} fill={`url(#${id})`} />
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
