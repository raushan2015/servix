// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../cn';

/** Dark card used for every content block. */
export function Panel({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn('rounded-card border border-line bg-panel', className)}
      {...props}
    />
  );
}

/** Panel heading with an optional right-hand action (e.g. "View All"). */
export function PanelHeader({
  title,
  action,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex items-center justify-between gap-2', className)}>
      <h2 className="text-[0.9rem] font-semibold text-ink">{title}</h2>
      {action}
    </header>
  );
}
