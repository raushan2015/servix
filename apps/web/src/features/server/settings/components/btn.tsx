// Author: RAUSHAN KUMAR CHAUDHARY
import type { ButtonHTMLAttributes, ReactNode } from 'react';

const VARIANTS = {
  primary: 'border-brand-deep bg-brand-deep text-white hover:bg-brand',
  outline: 'border-line-strong bg-[#071d39] text-ink hover:border-brand/60',
  danger: 'border-red/60 bg-[#5a1422] text-white hover:bg-[#7a1a2e]',
  amber: 'border-amber/70 bg-[#b9780f] text-white hover:bg-[#cf8a18]',
  success: 'border-green/40 bg-green/15 text-green hover:bg-green/25',
  ghost: 'border-transparent bg-transparent text-ink-2 hover:text-white',
} as const;

const SIZES = { xs: 'h-[1.55rem] px-[0.5rem] text-[0.68rem] gap-[0.3rem]', sm: 'h-[1.85rem] px-[0.7rem] text-[0.74rem] gap-[0.4rem]', md: 'h-[2.2rem] px-[0.9rem] text-[0.8rem] gap-[0.5rem]' } as const;

/** Button in the Settings mockups' styles. */
export function Btn({ variant = 'outline', size = 'sm', icon, children, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES; icon?: ReactNode }) {
  return (
    <button type="button" {...props} className={`inline-flex shrink-0 items-center justify-center rounded-[0.35rem] border font-medium whitespace-nowrap transition-colors max-lg:basis-auto [&>svg]:shrink-0 disabled:cursor-not-allowed disabled:opacity-45 ${VARIANTS[variant]} ${SIZES[size]} ${className ?? ''}`}>
      {icon}
      {children}
    </button>
  );
}
