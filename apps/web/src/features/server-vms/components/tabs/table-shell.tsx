// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/** Header row + rows with a shared grid template (the non-VM tabs). */
export function TableShell({
  cols,
  head,
  children,
  empty,
  toolbar,
}: {
  cols: string;
  head: string[];
  children: ReactNode;
  empty?: string | false;
  toolbar?: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {toolbar && (
        <div className="flex items-center gap-[0.6rem] px-[0.9rem] py-[0.6rem]">{toolbar}</div>
      )}
      <div
        className={`grid ${cols} h-[2.1rem] shrink-0 items-center gap-x-[0.6rem] border-y border-line bg-panel-2/60 px-[0.9rem] text-[0.74rem] text-ink`}
      >
        {head.map((h, i) => (
          <span key={i}>{h}</span>
        ))}
      </div>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {children}
        {empty && <li className="py-[2rem] text-center text-[0.84rem] text-ink-2">{empty}</li>}
      </ul>
    </div>
  );
}

export const rowClass =
  'grid h-[2.7rem] items-center gap-x-[0.6rem] border-b border-line-soft px-[0.9rem] text-[0.76rem] text-ink';
export const iconBtn =
  'flex h-[1.7rem] items-center justify-center gap-[0.3rem] rounded-[0.3rem] border border-line-strong px-[0.5rem] text-[0.72rem] text-ink hover:border-brand/60 disabled:opacity-40';
export const primaryBtn =
  'flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] bg-brand-deep px-[0.8rem] text-[0.74rem] text-white hover:bg-brand';
