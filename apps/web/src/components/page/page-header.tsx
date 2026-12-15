// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-[1rem]">
      <div>
        <h1 className="text-[1.85rem] leading-[2.2rem] font-bold tracking-[-0.01em] text-white">{title}</h1>
        {subtitle && <p className="mt-[0.2rem] text-[0.95rem] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-[0.6rem]">{actions}</div>}
    </div>
  );
}
