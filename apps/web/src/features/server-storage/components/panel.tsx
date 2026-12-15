// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/** Storage page card: title (plus extra) on the left, controls on the right, body below. */
export function Panel({ title, extra, right, children, className }: { title: ReactNode; extra?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`flex min-h-0 min-w-0 flex-col rounded-card border border-line bg-panel ${className ?? ''}`}>
      <header className="flex shrink-0 items-center gap-[0.8rem] px-[0.85rem] pt-[0.7rem] pb-[0.5rem]">
        <h2 className="shrink-0 text-[0.98rem] font-semibold whitespace-nowrap text-white">{title}</h2>
        {extra}
        {right && <div className="ml-auto flex min-w-0 items-center gap-[0.45rem]">{right}</div>}
      </header>
      {children}
    </section>
  );
}
