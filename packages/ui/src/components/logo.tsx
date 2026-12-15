// Author: RAUSHAN KUMAR CHAUDHARY
import { cn } from '../cn';

/** The Servix mark. */
export function LogoMark({ className, glow = true }: { className?: string; glow?: boolean }) {
  return (
    <img
      src="/images/brand/app-icon-512.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn('select-none object-contain', glow && 'drop-shadow-[0_0_0.5rem_rgba(56,160,255,0.45)]', className)}
    />
  );
}

interface LogoProps {
  className?: string;
  /** Size preset: `sm` sidebar/footer, `md` top bar, `lg` auth pages. */
  size?: 'xs' | 'sm' | 'md' | 'ml' | 'lg';
  showTagline?: boolean;
}

const SIZES = {
  xs: { mark: 'h-4 w-4', word: 'text-[0.8rem]', tag: 'hidden' },
  sm: { mark: 'h-7 w-7', word: 'text-[1.15rem]', tag: 'text-[0.42rem]' },
  md: { mark: 'h-[2.2rem] w-[2.2rem]', word: 'text-[1.5rem]', tag: 'text-[0.44rem]' },
  ml: { mark: 'h-[2.85rem] w-[2.85rem]', word: 'text-[1.95rem]', tag: 'text-[0.56rem]' },
  lg: { mark: 'h-14 w-14', word: 'text-[2.35rem]', tag: 'text-[0.72rem]' },
} as const;

export function Logo({ className, size = 'md', showTagline = true }: LogoProps) {
  const s = SIZES[size];
  return (
    <span className={cn('inline-flex items-center gap-[0.55em]', className)}>
      <LogoMark className={cn('shrink-0', s.mark)} />
      <span className="flex flex-col leading-none">
        <span className={cn('font-brand font-black tracking-[-0.005em] text-white', s.word)}>SERVIX</span>
        {showTagline && size !== 'xs' && (
          <span className={cn('mt-[0.3em] font-medium tracking-[0.12em] text-ink-2 uppercase', s.tag)}>by TECHSHAN</span>
        )}
      </span>
    </span>
  );
}
