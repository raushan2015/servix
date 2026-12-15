// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/** Label / value pairs in two columns. */
export function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[6.6rem_minmax(0,1fr)] gap-y-[0.36rem] text-[0.74rem]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink">{k}</dt>
          <dd className="truncate text-white">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
