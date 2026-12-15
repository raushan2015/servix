// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { cn } from '../cn';

const PRIORITY = {
  urgent: 'bg-red/20 text-red border-red/40',
  high: 'bg-[#5b1d3a]/70 text-[#ff6b8a] border-[#ff6b8a]/30',
  medium: 'bg-amber/15 text-amber border-amber/30',
  low: 'bg-white/8 text-muted border-white/15',
} as const;

export type Priority = keyof typeof PRIORITY;

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-[1.1rem] min-w-[2.8rem] items-center justify-center rounded-[0.3rem] border px-[0.4rem] text-[0.62rem] font-medium capitalize',
        PRIORITY[priority],
        className,
      )}
    >
      {priority}
    </span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-[0.3rem] border border-line-strong bg-panel-3 px-[0.4rem] py-[0.1rem] text-[0.62rem] text-ink-2', className)}>
      {children}
    </span>
  );
}

export function StatusDot({ color = 'var(--color-green)', className, pulse }: { color?: string; className?: string; pulse?: boolean }) {
  return (
    <span className={cn('relative inline-flex h-[0.5rem] w-[0.5rem]', className)}>
      {pulse && <span className="absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden" style={{ background: color }} />}
      <span className="relative inline-flex h-full w-full rounded-full" style={{ background: color }} />
    </span>
  );
}
