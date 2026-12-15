// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComponentProps } from 'react';
import { cn } from '../cn';

const VARIANTS = {
  primary: 'bg-brand-gradient text-white shadow-[0_0_1rem_rgba(47,132,252,0.35)] hover:brightness-110',
  solid: 'bg-brand-deep text-white hover:bg-brand',
  outline: 'border border-line-strong bg-panel-3/60 text-ink hover:border-brand/60 hover:bg-panel-3',
  ghost: 'text-ink-2 hover:bg-white/5 hover:text-ink',
} as const;

export function Button({
  variant = 'outline',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-[0.5rem] rounded-[0.45rem] text-[0.85rem] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
