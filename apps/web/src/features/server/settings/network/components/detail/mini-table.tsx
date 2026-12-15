// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/** Small bordered table for the detail tabs. */
export function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  return (
    <div className="overflow-y-auto rounded-[0.35rem] border border-line">
      <table className="w-full text-left text-[0.74rem]">
        <thead className="bg-[#0a1e3d] text-ink-2">
          <tr className="h-[1.9rem]">
            {head.map((h) => (
              <th key={h} className="px-[0.6rem] font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="h-[2rem] border-t border-line text-ink">
              {r.map((c, j) => (
                <td key={j} className="truncate px-[0.6rem]">
                  {c}
                </td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={head.length} className="py-[1rem] text-center text-muted">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
