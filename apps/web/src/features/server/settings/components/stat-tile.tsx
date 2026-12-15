// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideProps } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { IconTile } from './icon-tile';

/** One of the five totals across the top of a Settings page. */
export function StatTile({ icon, tone, label, value, sub, extra, className, dense, compact }: { icon: ComponentType<LucideProps>; tone?: 'blue' | 'green' | 'amber' | 'red' | 'purple'; label: string; value: ReactNode; sub?: ReactNode; extra?: ReactNode; className?: string; /** Narrow tiles: tighter padding so labels fit. */ dense?: boolean; /** Six tiles in a row: smaller icon and value. */ compact?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center rounded-card border border-line bg-panel ${dense ? 'gap-[0.6rem] px-[0.6rem]' : 'gap-[0.8rem] px-[0.8rem]'} ${className ?? ''}`}>
      <IconTile icon={icon} tone={tone} size={compact ? 'md' : 'lg'} filled />
      <div className="min-w-0 flex-1">
        <p className={`truncate text-ink-2 ${compact ? 'text-[0.7rem]' : 'text-[0.74rem]'}`}>{label}</p>
        <div className={`truncate font-semibold text-white ${compact ? 'text-[1rem] leading-[1.4rem]' : 'text-[1.12rem] leading-[1.55rem]'}`}>{value}</div>
        {sub != null && <div className={`truncate text-ink-2 ${compact ? 'text-[0.66rem]' : 'text-[0.72rem]'}`}>{sub}</div>}
      </div>
      {extra}
    </div>
  );
}
