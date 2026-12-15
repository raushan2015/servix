// Author: RAUSHAN KUMAR CHAUDHARY
/** Tiny area chart for the stat tiles (values oldest → newest). */
export function Sparkline({ values, color = '#2b8dff', max, className }: { values: number[]; color?: string; max?: number; className?: string }) {
  const w = 100;
  const h = 32;
  const pts = values.length > 1 ? values : [0, 0];
  const top = Math.max(max ?? 0, ...pts, 0.0001);
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * w, h - (Math.max(0, v) / top) * (h - 2) - 1] as const);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const id = `sl${color.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.45" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
