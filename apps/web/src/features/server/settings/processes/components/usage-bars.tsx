// Author: RAUSHAN KUMAR CHAUDHARY
/** Name, bar and value per line (top processes by CPU or memory). */
export function UsageBars({ rows, max, color, format }: { rows: { name: string; value: number }[]; max: number; color: string; format: (v: number) => string }) {
  return (
    <ul className="mx-[0.8rem] mt-[0.55rem] space-y-[0.42rem]">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[5.5rem_minmax(0,1fr)_3.6rem] items-center gap-[0.5rem] text-[0.74rem]">
          <span className="truncate text-ink" title={r.name}>
            {r.name}
          </span>
          <span className="h-[0.6rem] rounded-full bg-[#10233f]">
            <span className="block h-full rounded-full" style={{ width: `${Math.max(3, Math.min(100, (r.value / (max || 1)) * 100))}%`, background: color }} />
          </span>
          <span className="text-right text-ink">{format(r.value)}</span>
        </li>
      ))}
      {!rows.length && <li className="text-[0.74rem] text-ink-2">—</li>}
    </ul>
  );
}
