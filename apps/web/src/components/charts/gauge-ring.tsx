// Author: RAUSHAN KUMAR CHAUDHARY
/** Ring gauge (Infrastructure Resources). */
export function GaugeRing({ pct, color, label, size = '4.6rem' }: { pct: number; color: string; label: string; size?: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, pct));
  return (
    <svg viewBox="0 0 76 76" style={{ width: size, height: size }} role="img" aria-label={`${label} ${v}%`}>
      <circle cx="38" cy="38" r={r} fill="none" stroke="#1d2f4a" strokeWidth="7" />
      <circle cx="38" cy="38" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 38 38)" />
      <text x="38" y="43.5" textAnchor="middle" className="fill-white text-[15px] font-semibold">
        {v}%
      </text>
    </svg>
  );
}
